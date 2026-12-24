/* The questions that read a repository: its remotes, where HEAD is, the branches and tags, the commits and what they
   changed. */
import { ignored as letGo } from '../../log';
import { ChangeState, RefKind } from '../../storage/gen/adp/storage/v1/git_pb';
import type { CommitRead, FileRead, RefRead, RemoteRead } from '../port';
import { asBuffer } from './file-system';
import { indexOf } from './index-file';
import {
  EMPTY_TREE,
  filesOf,
  iso,
  commitRead,
  byPath,
  refuse,
  short,
  type Leaf,
  type Commit,
  type Answering,
  type Repository,
} from './repository';
import git from 'isomorphic-git';
import { textOrder } from '../../platform/order';

/* How the browser's git answers the rows that only read: the log, refs, files and their history. */
export function reads(r: Repository): Answering {
  const { settings, fs, at, shallowOf, commitOf, commitNamed, headOf, branchOf, reachable, logOf, upstreamOf, apart } =
    r;

  /* the branches, the remotes' branches and the tags, each with the commit it points at, in the order of their full
     names */
  const refs = async (dir: string): Promise<RefRead[]> => {
    const found: Array<[string, RefRead]> = [];
    /* the commit a ref names: a tag with a message names its commit */
    const named = async (full: string): Promise<string> =>
      commitNamed(dir, await git.resolveRef({ ...at(dir), ref: full }));
    const read = (name: string, kind: RefKind, full: string): RefRead => ({
      name,
      label: kind === RefKind.REMOTE ? name.slice(name.indexOf('/') + 1) : name,
      kind,
      hash: short(full),
      full,
      upstream: '',
      ahead: 0,
      behind: 0,
    });
    for (const branch of await git.listBranches({ ...at(dir) })) {
      const full = `refs/heads/${branch}`;
      const ref = read(branch, RefKind.LOCAL, await named(full));
      const followed = await upstreamOf(dir, branch);
      if (followed) {
        ref.upstream = followed.name;
        const theirs = await git.resolveRef({ ...at(dir), ref: followed.ref }).catch(letGo('git/browser'));
        if (theirs) {
          [ref.ahead, ref.behind] = await apart(dir, ref.full, theirs);
        }
      }
      found.push([full, ref]);
    }
    for (const remote of await git.listRemotes({ ...at(dir) })) {
      for (const branch of await git.listBranches({ ...at(dir), remote: remote.remote })) {
        /* the branch a remote has checked out is no branch of its own */
        if (branch === 'HEAD') {
          continue;
        }
        const full = `refs/remotes/${remote.remote}/${branch}`;
        found.push([full, read(`${remote.remote}/${branch}`, RefKind.REMOTE, await named(full))]);
      }
    }
    for (const tag of await git.listTags({ ...at(dir) })) {
      const full = `refs/tags/${tag}`;
      found.push([full, read(tag, RefKind.TAG, await named(full))]);
    }
    found.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    return found.map(([, ref]) => ref);
  };

  /* every commit a branch, a remote's branch or a tag points at, and HEAD (--all) */
  const allTips = async (dir: string): Promise<string[]> => {
    const tips: string[] = [];
    const head = await headOf(dir);
    if (head) {
      tips.push(head);
    }
    for (const branch of await git.listBranches({ ...at(dir) })) {
      tips.push(await commitNamed(dir, `refs/heads/${branch}`));
    }
    for (const remote of await git.listRemotes({ ...at(dir) })) {
      for (const branch of await git.listBranches({ ...at(dir), remote: remote.remote })) {
        if (branch !== 'HEAD') {
          tips.push(await commitNamed(dir, `refs/remotes/${remote.remote}/${branch}`));
        }
      }
    }
    for (const tag of await git.listTags({ ...at(dir) })) {
      tips.push(await commitNamed(dir, `refs/tags/${tag}`));
    }
    return tips;
  };
  const partOf = (shown: Array<{ commit: Commit; parents: string[] }>, limit: number, skip: number): CommitRead[] =>
    shown.slice(skip, skip + limit).map(({ commit, parents }) => commitRead(commit, parents, settings.utc));

  /* what two trees differ in, in the order of the paths, with a file that moved unchanged as renamed */
  const differing = (from: Map<string, Leaf>, to: Map<string, Leaf>): FileRead[] => {
    const files: FileRead[] = [];
    const gone: string[] = [];
    const come: string[] = [];
    for (const path of new Set([...from.keys(), ...to.keys()])) {
      const a = from.get(path);
      const b = to.get(path);
      if (a && b) {
        if (a.oid !== b.oid || a.mode !== b.mode) {
          files.push({ path, state: ChangeState.MODIFIED });
        }
      } else if (a) {
        gone.push(path);
      } else {
        come.push(path);
      }
    }
    for (const path of gone.sort(textOrder)) {
      const moved = come.find(other => to.get(other)?.oid === from.get(path)?.oid);
      if (moved) {
        come.splice(come.indexOf(moved), 1);
        files.push({ path: moved, state: ChangeState.RENAMED, previous: path });
      } else {
        files.push({ path, state: ChangeState.DELETED });
      }
    }
    for (const path of come) {
      files.push({ path, state: ChangeState.ADDED });
    }
    return files.sort(byPath);
  };

  return {
    version: async () => `git version 2.47.0 (isomorphic-git ${settings.version ?? git.version()})\n`,
    remotes: async dir => (await git.listRemotes({ ...at(dir) })).map(remote => remote.remote),
    remoteAddress: async (dir, [name, push]) => {
      const url =
        (push ? await git.getConfig({ ...at(dir), path: `remote.${String(name)}.pushurl` }) : undefined) ??
        (await git.getConfig({ ...at(dir), path: `remote.${String(name)}.url` }));
      return typeof url === 'string' ? url : refuse(`error: No such remote '${String(name)}'`, 2);
    },
    /* each remote's address to fetch from, and to push to where that is another, in the order of their names */
    remotesWithAddresses: async dir => {
      const read: RemoteRead[] = [];
      const remotes = (await git.listRemotes({ ...at(dir) })).sort((a, b) =>
        a.remote < b.remote ? -1 : a.remote > b.remote ? 1 : 0,
      );
      for (const { remote, url } of remotes) {
        const push = (await git.getConfig({ ...at(dir), path: `remote.${remote}.pushurl` })) ?? url;
        read.push({ name: remote, address: url, pushAddress: push === url ? '' : String(push) });
      }
      return read;
    },
    headBranch: async dir => (await branchOf(dir)) ?? '',
    headTag: async dir => {
      const head = await headOf(dir);
      if (!head) {
        return '';
      }
      for (const tag of (await git.listTags({ ...at(dir) })).sort(textOrder)) {
        if ((await commitNamed(dir, `refs/tags/${tag}`)) === head) {
          return tag;
        }
      }
      return '';
    },
    lastCommit: async dir => {
      const head = await headOf(dir);
      if (!head) {
        return null;
      }
      const commit = await commitOf(dir, head, await shallowOf(dir));
      return {
        hash: commit.oid,
        short: short(commit.oid),
        author: commit.author.name,
        date: iso(commit.author, settings.utc),
        subject: commit.message.split('\n\n')[0].replace(/\n/g, ' ').trim(),
      };
    },
    aheadBehind: async (dir, [upstream]) => {
      const head = await headOf(dir);
      const theirs = await commitNamed(dir, String(upstream));
      if (!head) {
        return refuse("fatal: ambiguous argument 'HEAD...': unknown revision or path not in the working tree.");
      }
      const [ahead, behind] = await apart(dir, head, theirs);
      return { ahead, behind };
    },
    where: async dir => {
      const top = await git.findRoot({ fs, filepath: dir }).catch(letGo('git/browser'));
      if (!top) {
        return refuse('fatal: not a git repository (or any of the parent directories): .git');
      }
      return { top, own: `${top}/.git`, common: top === dir ? '.git' : `${top}/.git` };
    },
    refs: async dir => refs(dir),
    log: async (dir, [limit, skip, from, within]) => {
      const start = from ? await commitNamed(dir, String(from)) : await headOf(dir);
      if (!start) {
        return refuse('fatal: your current branch appears to be broken');
      }
      return partOf(await logOf(dir, [start], String(within)), Number(limit), Number(skip));
    },
    logAll: async (dir, [limit, skip, within]) =>
      partOf(await logOf(dir, await allTips(dir), String(within)), Number(limit), Number(skip)),
    containing: async (dir, [commit]) => {
      const oid = await commitNamed(dir, String(commit));
      const names: string[] = [];
      for (const branch of (await git.listBranches({ ...at(dir) })).sort(textOrder)) {
        if ((await reachable(dir, await commitNamed(dir, `refs/heads/${branch}`))).has(oid)) {
          names.push(branch);
        }
      }
      const remotes: string[] = [];
      for (const remote of await git.listRemotes({ ...at(dir) })) {
        for (const branch of await git.listBranches({ ...at(dir), remote: remote.remote })) {
          if (
            branch !== 'HEAD' &&
            (await reachable(dir, await commitNamed(dir, `refs/remotes/${remote.remote}/${branch}`))).has(oid)
          ) {
            remotes.push(`${remote.remote}/${branch}`);
          }
        }
      }
      return [...names, ...remotes.sort(textOrder)];
    },
    show: async (dir, [hash, root]) => {
      const oid = await commitNamed(dir, String(hash));
      const commit = await commitOf(dir, oid, await shallowOf(dir));
      const within = root === '' || root === '.' ? '' : String(root);
      const shown = commitRead(commit, commit.parents, settings.utc);
      /* the files of a merge are what it brought in beside its first parent, which is asked as a difference */
      if (commit.parents.length > 1) {
        return { commit: shown, files: [] };
      }
      const before = commit.parents.length
        ? await filesOf(fs, dir, (await commitOf(dir, commit.parents[0], new Set())).tree, within)
        : new Map<string, Leaf>();
      const files = differing(before, await filesOf(fs, dir, commit.tree, within));
      /* a commit that changed nothing of the folder it is asked of is not shown at all */
      return { commit: files.length || !within ? shown : null, files };
    },
    fileAt: async (dir, [rev, file]) => {
      const oid = await commitNamed(dir, String(rev));
      try {
        return asBuffer((await git.readBlob({ ...at(dir), oid, filepath: String(file) })).blob);
      } catch {
        return null;
      }
    },
    diff: async (dir, [from, to, within]) => {
      const folder = within === '.' || within === '' ? '' : String(within);
      /* the files of a commit; the tree with no file in it, which every git knows without keeping it, has none */
      const files = async (rev: string): Promise<Map<string, Leaf>> =>
        rev === EMPTY_TREE
          ? new Map()
          : filesOf(fs, dir, (await commitOf(dir, await commitNamed(dir, rev), new Set())).tree, folder);
      return differing(await files(String(from)), await files(String(to)));
    },
    outgoing: async (dir, [upstream, branch]) => {
      const theirs = await commitNamed(dir, String(upstream));
      const ours = await commitNamed(dir, String(branch));
      const shown = await logOf(dir, [ours], '', await reachable(dir, theirs));
      return shown.map(({ commit }) => commitRead(commit, commit.parents, settings.utc));
    },
    checkName: async (_dir, [name]) => {
      const value = String(name);
      const wrong =
        value === 'HEAD' ||
        value.startsWith('-') ||
        value.split('/').some(part => part.startsWith('.') || part.endsWith('.lock')) ||
        value.endsWith('.');
      if (wrong) {
        refuse(`fatal: '${value}' is not a valid branch name`);
      }
    },
    conflictSide: async (dir, [side, file]) => {
      const stage = { base: 1, ours: 2, theirs: 3 }[side as 'base'];
      const entry = (await indexOf(fs, `${dir}/.git`)).find(found => found.path === file && found.stage === stage);
      return entry ? asBuffer((await git.readBlob({ ...at(dir), oid: entry.oid })).blob) : null;
    },
  };
}
