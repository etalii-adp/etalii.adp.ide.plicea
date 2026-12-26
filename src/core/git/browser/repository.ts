/* What the browser's git is handed, and what every question reads of a repository with isomorphic-git: its commits,
   their trees, the folder's files and what is ignored (etalii.adp spec 105, contracts/browser-git.md; spec 109,
   contracts/git-questions.md). */
import { ignored as letGo } from '../../log';
import { ChangeState } from '../../storage/gen/adp/storage/v1/git_pb';
import type { AnswerOf, CommitRead } from '../port';
import { GitRefused, type GitRow } from '../program/run';
import type { Credentials } from './credentials';
import { encoder, type RunnerFs, type Bytes } from './file-system';
import ignore from 'ignore';
import git from 'isomorphic-git';

export interface BrowserGitSettings {
  fs: RunnerFs;
  /** how isomorphic-git reaches a repository over HTTP */
  http?: Parameters<typeof git.fetch>[0]['http'];
  /** the repository's address as the program shows it, which is GitHub's */
  address: string;
  /** where a fetch of that address goes instead: the relay */
  through?: string;
  /** what every request to the relay carries (an `Origin` in the tests) */
  headers?: Record<string, string>;
  /** the time of a commit: now, unless a test pins it */
  now?: () => Date;
  /** what isomorphic-git says it is */
  version?: string;
  /** who commits where a repository names nobody, as git's global configuration says it: the online version's visitor */
  identity?: { name: string; email: string };
  /** the relay's address, whose second passage takes a visitor's push of their own repository (spec 106) */
  relay?: string;
  /** the tokens a visitor pushes with */
  credentials?: Credentials;
  /* how a time in UTC ends: "Z" as newer git prints it (2.56 does), or "+00:00" as older git does (2.43) */
  utc?: 'Z' | '+00:00';
}

/* the rows git answers outside a repository: what it is, where one is, and making one */
export const OUTSIDE: ReadonlySet<GitRow> = new Set<GitRow>([
  'version',
  'where',
  'clone',
  'cloneBare',
  'init',
  'checkName',
]);

/** What the online version cannot do in a browser (FR-004). */
export const NOT_HERE = 'This is not available in the online version: it keeps its repository in this browser.';
/** What would send something to the repository (FR-019). */
export const SENDS_NOTHING =
  'The online version keeps its commits in this browser and sends nothing to the repository.';

export const NOT_AVAILABLE: readonly GitRow[] = ['rebase', 'rebaseGoing', 'mergePreview'];

export const refuse = (words: string, code = 128): never => {
  throw new GitRefused(words, code);
};
export const ZERO = '0'.repeat(40);
export const short = (oid: string): string => oid.slice(0, 7);
export const mode = (value: number): string => value.toString(8).padStart(6, '0');

export interface Leaf {
  mode: number;
  oid: string;
}
/* every file of a tree by its path */
/* the tree with no file in it, as every git knows it without keeping it: what a commit without a parent is compared with */
export const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

/* The files of a commit's tree, by path, below a folder of it. */
export async function filesOf(fs: RunnerFs, dir: string, oid: string, within = ''): Promise<Map<string, Leaf>> {
  const files = new Map<string, Leaf>();
  const walk = async (tree: string, prefix: string): Promise<void> => {
    const { tree: entries } = await git.readTree({ fs, dir, oid: tree });
    for (const entry of entries) {
      const path = prefix + entry.path;
      if (entry.type === 'tree') {
        if (!within || (within + '/').startsWith(path + '/') || path.startsWith(within + '/')) {
          await walk(entry.oid, path + '/');
        }
      } else if (!within || path.startsWith(within + '/')) {
        files.set(path, { mode: Number.parseInt(entry.mode, 8), oid: entry.oid });
      }
    }
  };
  await walk(oid, '');
  return files;
}

export interface Who {
  name: string;
  email: string;
  timestamp: number;
  timezoneOffset: number;
}
export interface Commit {
  oid: string;
  parents: string[];
  author: Who;
  committer: Who;
  message: string;
  tree: string;
}

/* a time as git's strict ISO 8601 says it, in the zone it was written in */
export function iso(who: Who, utc: 'Z' | '+00:00' = 'Z'): string {
  const offset = -who.timezoneOffset;
  if (offset === 0) {
    return new Date(who.timestamp * 1000).toISOString().slice(0, 19) + utc;
  }
  const local = new Date((who.timestamp + offset * 60) * 1000).toISOString().slice(0, 19);
  const sign = offset < 0 ? '-' : '+';
  const hours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, '0');
  const minutes = String(Math.abs(offset) % 60).padStart(2, '0');
  return `${local}${sign}${hours}:${minutes}`;
}
/* a commit as the port answers it, with the parents it is shown with */
export const commitRead = (commit: Commit, parents = commit.parents, utc?: 'Z' | '+00:00'): CommitRead => ({
  hash: commit.oid,
  short: short(commit.oid),
  parents,
  author: commit.author.name,
  email: commit.author.email,
  at: iso(commit.author, utc),
  committer: commit.committer.name,
  committed: iso(commit.committer, utc),
  message: commit.message.replace(/(?<!\n)\n+$/, ''),
});
/* The state of a file by its two letters, as git's status has them: what is staged, then what is in the folder. A file
   that is gone is deleted whatever was staged of it; one that git was told of and has no commit of is added. */
export function stateOf(xy: string): ChangeState {
  if (xy.includes('D')) {
    return ChangeState.DELETED;
  }
  if (xy.includes('A')) {
    return ChangeState.ADDED;
  }
  return ChangeState.MODIFIED;
}
export const byPath = <T extends { path: string }>(a: T, b: T): number =>
  a.path < b.path ? -1 : a.path > b.path ? 1 : 0;

/* what answers a question: handed the folder and what the question takes, as the table checked it */
export type Answering = { [N in GitRow]?: (dir: string, values: readonly unknown[]) => Promise<AnswerOf<N>> };

/* what repository gives */
export interface Repository {
  settings: BrowserGitSettings;
  fs: RunnerFs;
  now: () => Date;
  cache: object;
  at: (dir: string) => { fs: RunnerFs; dir: string; cache: object };
  shallowOf: (dir: string) => Promise<Set<string>>;
  commits: Map<string, Commit>;
  commitOf: (dir: string, oid: string, shallow: Set<string>) => Promise<Commit>;
  commitNamed: (dir: string, name: string) => Promise<string>;
  headOf: (dir: string) => Promise<string | undefined>;
  branchOf: (dir: string) => Promise<string | undefined>;
  history: (dir: string, from: string[], stop?: Set<string>) => Promise<Commit[]>;
  reachable: (dir: string, from: string) => Promise<Set<string>>;
  treeAt: (dir: string, tree: string, path: string) => Promise<string | undefined>;
  logOf: (
    dir: string,
    from: string[],
    within: string,
    stop?: Set<string>,
  ) => Promise<Array<{ commit: Commit; parents: string[] }>>;
  upstreamOf: (dir: string, branch: string) => Promise<{ name: string; ref: string } | undefined>;
  apart: (dir: string, ours: string, theirs: string) => Promise<[number, number]>;
  worktreeMode: (stats: { mode: number; isSymbolicLink: () => boolean }) => number;
  contentOf: (dir: string, path: string) => Promise<Bytes>;
  hashOf: (dir: string, path: string) => Promise<string>;
  worktreeOf: (dir: string, within: string) => Promise<Map<string, { mode: number; size: number; mtime: number }>>;
  ignoreText: (path: string) => Promise<string>;
  ignored: (dir: string, filepath: string) => Promise<boolean>;
}

/* What the browser's git needs of a repository on the file system: its commits, refs, branches and history, read the
   way git reads them. */
export function repository(settings: BrowserGitSettings): Repository {
  const { fs } = settings;
  const now = settings.now ?? (() => new Date());
  const cache = {};
  const at = (dir: string) => ({ fs, dir, cache });

  const shallowOf = async (dir: string): Promise<Set<string>> => {
    const text = (await fs.promises.readFile(`${dir}/.git/shallow`, 'utf8').catch(() => '')) as string;
    return new Set(text.split('\n').filter(Boolean));
  };
  const commits = new Map<string, Commit>();
  const commitOf = async (dir: string, oid: string, shallow: Set<string>): Promise<Commit> => {
    const kept = commits.get(oid);
    if (kept) {
      return { ...kept, parents: shallow.has(oid) ? [] : kept.parents };
    }
    const { commit } = await git.readCommit({ ...at(dir), oid });
    const read: Commit = {
      oid,
      parents: commit.parent,
      author: commit.author,
      committer: commit.committer,
      message: commit.message,
      tree: commit.tree,
    };
    commits.set(oid, read);
    return { ...read, parents: shallow.has(oid) ? [] : read.parents };
  };

  /* a branch, a tag, HEAD or a commit, as the commit it names */
  const commitNamed = async (dir: string, name: string): Promise<string> => {
    let oid: string | undefined;
    if (/^[0-9a-f]{4,40}$/.test(name)) {
      oid = await git.expandOid({ ...at(dir), oid: name }).catch(letGo('git/browser'));
    }
    if (!oid) {
      for (const full of name === 'HEAD'
        ? ['HEAD']
        : [name, `refs/heads/${name}`, `refs/tags/${name}`, `refs/remotes/${name}`]) {
        oid = await git.resolveRef({ ...at(dir), ref: full }).catch(letGo('git/browser'));
        if (oid) {
          break;
        }
      }
    }
    if (!oid) {
      return refuse(`fatal: ambiguous argument '${name}': unknown revision or path not in the working tree.`);
    }
    /* a tag with a message names its commit */
    for (;;) {
      const { type, object } = await git.readObject({ ...at(dir), oid, format: 'parsed' });
      if (type !== 'tag') {
        return oid;
      }
      oid = (object as { object: string }).object;
    }
  };
  const headOf = (dir: string): Promise<string | undefined> =>
    git.resolveRef({ ...at(dir), ref: 'HEAD' }).catch(letGo('git/browser'));
  const branchOf = (dir: string): Promise<string | undefined> =>
    git.currentBranch({ ...at(dir), fullname: false, test: true }).then(branch => branch || undefined);

  /* every commit from the given ones back, children before parents, newest first otherwise (--date-order) */
  const history = async (dir: string, from: string[], stop: Set<string> = new Set()): Promise<Commit[]> => {
    const shallow = await shallowOf(dir);
    const all = new Map<string, Commit>();
    const children = new Map<string, number>();
    const queue = [...from];
    while (queue.length) {
      const oid = queue.pop() as string;
      if (all.has(oid) || stop.has(oid)) {
        continue;
      }
      const commit = await commitOf(dir, oid, shallow);
      all.set(oid, commit);
      for (const parent of commit.parents) {
        if (stop.has(parent)) {
          continue;
        }
        children.set(parent, (children.get(parent) ?? 0) + 1);
        queue.push(parent);
      }
    }
    const ready = [...new Set(from)]
      .filter(oid => all.has(oid) && !children.get(oid))
      .map(oid => all.get(oid) as Commit);
    const ordered: Commit[] = [];
    while (ready.length) {
      ready.sort((a, b) => b.committer.timestamp - a.committer.timestamp);
      const next = ready.shift() as Commit;
      ordered.push(next);
      for (const parent of next.parents) {
        const left = (children.get(parent) ?? 0) - 1;
        children.set(parent, left);
        if (left === 0 && all.has(parent)) {
          ready.push(all.get(parent) as Commit);
        }
      }
    }
    return ordered;
  };
  const reachable = async (dir: string, from: string): Promise<Set<string>> =>
    new Set((await history(dir, [from])).map(commit => commit.oid));

  /* What a commit changed of a path, by the trees: whether the two have the same there. */
  const treeAt = async (dir: string, tree: string, path: string): Promise<string | undefined> => {
    if (!path) {
      return tree;
    }
    let oid = tree;
    for (const name of path.split('/')) {
      const { tree: entries } = await git.readTree({ ...at(dir), oid });
      const found = entries.find(entry => entry.path === name);
      if (!found) {
        return undefined;
      }
      oid = found.oid;
    }
    return oid;
  };

  /* A log as `git log --date-order` prints it, of a folder where one is named: a commit is shown where it changed the
     folder, a merge that has the folder as one of its parents had follows that parent alone, and the parents a shown
     commit is printed with are the nearest shown ones (--parents). */
  const logOf = async (
    dir: string,
    from: string[],
    within: string,
    stop = new Set<string>(),
  ): Promise<Array<{ commit: Commit; parents: string[] }>> => {
    const shallow = await shallowOf(dir);
    if (!within) {
      return (await history(dir, from, stop)).map(commit => ({ commit, parents: commit.parents }));
    }
    const followed = new Map<string, string[]>();
    const shown = new Set<string>();
    const queue = [...from];
    const seen = new Set<string>();
    while (queue.length) {
      const oid = queue.pop() as string;
      if (seen.has(oid) || stop.has(oid)) {
        continue;
      }
      seen.add(oid);
      const commit = await commitOf(dir, oid, shallow);
      const mine = await treeAt(dir, commit.tree, within);
      const theirs = await Promise.all(
        commit.parents.map(async parent => treeAt(dir, (await commitOf(dir, parent, shallow)).tree, within)),
      );
      const same = commit.parents.findIndex((_, n) => theirs[n] === mine);
      if (same >= 0) {
        followed.set(oid, [commit.parents[same]]);
      } else {
        followed.set(oid, commit.parents);
        if (mine !== undefined || theirs.some(tree => tree !== undefined)) {
          shown.add(oid);
        }
      }
      queue.push(...(followed.get(oid) as string[]));
    }
    const nearest = (oid: string, path = new Set<string>()): string[] => {
      if (shown.has(oid)) {
        return [oid];
      }
      if (path.has(oid)) {
        return [];
      }
      path.add(oid);
      return (followed.get(oid) ?? []).flatMap(parent => nearest(parent, path));
    };
    const ordered = await history(dir, from, stop);
    return ordered
      .filter(commit => shown.has(commit.oid))
      .map(commit => ({
        commit,
        parents: [...new Set((followed.get(commit.oid) ?? []).flatMap(parent => nearest(parent)))],
      }));
  };

  /* the branch the one that is checked out follows, and where its remote's copy of it is */
  const upstreamOf = async (dir: string, branch: string): Promise<{ name: string; ref: string } | undefined> => {
    const remote = await git.getConfig({ ...at(dir), path: `branch.${branch}.remote` });
    const merge = await git.getConfig({ ...at(dir), path: `branch.${branch}.merge` });
    if (!remote || !merge) {
      return undefined;
    }
    const name = String(merge).replace(/^refs\/heads\//, '');
    /* a branch that follows a branch of its own repository */
    if (remote === '.') {
      return { name, ref: `refs/heads/${name}` };
    }
    return { name: `${remote}/${name}`, ref: `refs/remotes/${remote}/${name}` };
  };
  /* how many commits each of two has that the other has not */
  const apart = async (dir: string, ours: string, theirs: string): Promise<[number, number]> => {
    const a = await reachable(dir, ours);
    const b = await reachable(dir, theirs);
    return [[...a].filter(oid => !b.has(oid)).length, [...b].filter(oid => !a.has(oid)).length];
  };

  /* ---- the state of the files ---- */

  const worktreeMode = (stats: { mode: number; isSymbolicLink: () => boolean }): number =>
    stats.isSymbolicLink() ? 0o120000 : stats.mode & 0o111 ? 0o100755 : 0o100644;
  const contentOf = async (dir: string, path: string): Promise<Bytes> => {
    const stats = await fs.promises.lstat(`${dir}/${path}`);
    if (stats.isSymbolicLink() && fs.promises.readlink) {
      return encoder.encode(await fs.promises.readlink(`${dir}/${path}`));
    }
    return (await fs.promises.readFile(`${dir}/${path}`)) as Bytes;
  };
  const hashOf = async (dir: string, path: string): Promise<string> =>
    (await git.hashBlob({ object: await contentOf(dir, path) })).oid;
  /* every file of the folder by its path, but git's own */
  const worktreeOf = async (
    dir: string,
    within: string,
  ): Promise<Map<string, { mode: number; size: number; mtime: number }>> => {
    const found = new Map<string, { mode: number; size: number; mtime: number }>();
    const walk = async (folder: string): Promise<void> => {
      const names = await fs.promises.readdir(folder ? `${dir}/${folder}` : dir).catch(() => [] as string[]);
      for (const name of names) {
        const path = folder ? `${folder}/${name}` : name;
        if (path === '.git') {
          continue;
        }
        const stats = await fs.promises.lstat(`${dir}/${path}`);
        if (stats.isDirectory()) {
          await walk(path);
        } else {
          found.set(path, { mode: worktreeMode(stats), size: stats.size, mtime: Math.floor(stats.mtimeMs / 1000) });
        }
      }
    };
    await walk(within);
    return found;
  };
  /* what git ignores, as git's isIgnored reads it but with a folder's own "/" kept, so that "build/" matches the folder build */
  const ignoreText = async (path: string): Promise<string> =>
    String(await fs.promises.readFile(path, 'utf8').catch(() => ''));
  const ignored = async (dir: string, filepath: string): Promise<boolean> => {
    const folder = filepath.endsWith('/');
    const pieces = filepath.split('/').filter(Boolean);
    if (pieces[pieces.length - 1] === '.git') {
      return true;
    }
    const excludes = await ignoreText(`${dir}/.git/info/exclude`);
    let ignoring = false;
    for (let i = 0; i < pieces.length; i++) {
      const rules = ignore();
      if (i === 0) {
        rules.add(excludes);
      }
      rules.add(await ignoreText(i ? `${dir}/${pieces.slice(0, i).join('/')}/.gitignore` : `${dir}/.gitignore`));
      const rest = pieces.slice(i);
      /* a folder above that is ignored holds everything in it */
      for (let n = 1; n < rest.length; n++) {
        if (rules.ignores(rest.slice(0, n).join('/') + '/')) {
          return true;
        }
      }
      const path = rest.join('/') + (folder ? '/' : '');
      ignoring = ignoring ? !rules.test(path).unignored : rules.test(path).ignored;
    }
    return ignoring;
  };

  return {
    settings,
    fs,
    now,
    cache,
    at,
    shallowOf,
    commits,
    commitOf,
    commitNamed,
    headOf,
    branchOf,
    history,
    reachable,
    treeAt,
    logOf,
    upstreamOf,
    apart,
    worktreeMode,
    contentOf,
    hashOf,
    worktreeOf,
    ignoreText,
    ignored,
  };
}
