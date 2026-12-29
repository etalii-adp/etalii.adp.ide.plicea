/* A repository of Git in the browser. */
import git from 'isomorphic-git';
import ignore from 'ignore';
import { type BrowserGitSettings, type Commit, refuse } from '../repository';
import { type Bytes, type RunnerFs, encoder } from '../file-system';
import { ignored as letGo } from '../../../log';
import { nth } from '../../../platform/present';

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
    const read = async (file: string) => String(await fs.promises.readFile(file, 'utf8').catch(() => ''));
    /* a folder checked out beside the repository, as a linked component is, has a file .git that names where it is kept */
    const elsewhere = /^gitdir: (.+)$/m.exec(await read(`${dir}/.git`))?.[1];
    const text = await read(`${elsewhere ?? `${dir}/.git`}/shallow`);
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
        followed.set(oid, [nth(commit.parents, same)]);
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
    const remote = (await git.getConfig({ ...at(dir), path: `branch.${branch}.remote` })) as string | undefined;
    const merge = (await git.getConfig({ ...at(dir), path: `branch.${branch}.merge` })) as string | undefined;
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
