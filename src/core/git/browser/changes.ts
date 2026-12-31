/* The state of a folder's files, and the questions that stage, commit and take back changes. */
import { ignored as letGo } from '../../log';
import { ChangeState } from '../../storage/gen/adp/storage/v1/git_pb';
import type { StatusAnswer } from '../port';
import type { Changed } from '../../platform/git-state';
import { indexOf, type Entry } from './index-file';
import { filesOf, stateOf, byPath, refuse, type Leaf, type Commit, type Answering } from './repository';
import type { Repository } from './repository/repository-class';
import type { Work } from './work';
import git from 'isomorphic-git';
import { textOrder } from '../../platform/texts/order';
import { leading } from '../../platform/present';

/* How the browser's git answers the rows about changes: status, diff, add, commit and their like. */
export function changes(r: Repository, w: Work): Answering {
  const {
    fs,
    at,
    shallowOf,
    commitOf,
    headOf,
    branchOf,
    upstreamOf,
    apart,
    worktreeMode,
    contentOf,
    hashOf,
    worktreeOf,
    ignored,
  } = r;
  const {
    person,
    cleaned,
    writeTree,
    indexTree,
    treeFiles,
    exists,
    writeFile,
    removeFile,
    pointHead,
    makeCommit,
    unmerged,
  } = w;

  /* the state of the files of a folder: what is checked out and what it follows, every change, and what is ignored */
  const status = async (dir: string, root: string): Promise<StatusAnswer> => {
    const within = root === '.' ? '' : root;
    const inside = (path: string) => !within || path.startsWith(within + '/');
    const head = await headOf(dir);
    const branch = await branchOf(dir);
    const read: StatusAnswer = {
      head: head ?? '',
      branch: branch ?? '',
      upstream: '',
      ahead: 0,
      behind: 0,
      changed: [],
      ignored: [],
    };
    if (branch) {
      const upstream = await upstreamOf(dir, branch);
      if (upstream) {
        read.upstream = upstream.name;
        const theirs = await git.resolveRef({ ...at(dir), ref: upstream.ref }).catch(letGo('git/browser'));
        if (theirs && head) {
          [read.ahead, read.behind] = await apart(dir, head, theirs);
        }
      }
    }
    const committed = head
      ? await filesOf(at(dir), (await commitOf(dir, head, new Set())).tree, within)
      : new Map<string, Leaf>();
    const index = (await indexOf(fs, `${dir}/.git`)).filter(entry => inside(entry.path));
    const staged = new Map(index.filter(entry => entry.stage === 0).map(entry => [entry.path, entry]));
    const conflicted = new Set(index.filter(entry => entry.stage > 0).map(entry => entry.path));
    const files = await worktreeOf(dir, within);
    /* An entry written in the same second as the index is racily clean, as git calls it: a file changed in that second
       to the same size, as `state: active` becomes `state: locked`, keeps the time the index has, so its content is
       compared instead. */
    const indexed = await fs.promises
      .lstat(`${dir}/.git/index`)
      .then(stats => Math.floor(stats.mtimeMs / 1000))
      .catch(() => 0);
    const changes: Changed[] = [];
    const removed: Array<{ path: string; leaf: Leaf }> = [];
    const added: Array<{ path: string; entry: Entry; xy: string }> = [];
    for (const path of new Set([...committed.keys(), ...staged.keys()])) {
      if (conflicted.has(path)) {
        continue;
      }
      const before = committed.get(path);
      const entry = staged.get(path);
      const file = files.get(path);
      let x = '.';
      if (!before) {
        x = 'A';
      } else if (!entry) {
        x = 'D';
      } else if (before.oid !== entry.oid || before.mode !== entry.mode) {
        x = 'M';
      }
      let y = '.';
      if (entry) {
        if (!file) {
          /* a file that is not laid out here is not gone (part.ts) */
          y = entry.skip ? '.' : 'D';
        } else if (file.mode !== entry.mode) {
          y = 'M';
        } else if (file.size !== entry.size || file.mtime !== entry.mtime || entry.mtime >= indexed) {
          if ((await hashOf(dir, path)) !== entry.oid) {
            y = 'M';
          }
        }
      }
      if (x === '.' && y === '.') {
        continue;
      }
      if (x === 'D') {
        removed.push({ path, leaf: before as Leaf });
      } else if (x === 'A') {
        added.push({ path, entry: entry as Entry, xy: x + y });
      } else {
        changes.push({ path, state: stateOf(x + y) });
      }
    }
    /* a file that was staged away and staged again under another name, the same, is renamed */
    for (const gone of removed) {
      const to = added.findIndex(add => add.entry.oid === gone.leaf.oid);
      if (to >= 0) {
        const [add] = leading(added.splice(to, 1), 1);
        changes.push({ path: add.path, state: ChangeState.RENAMED, previous: gone.path });
      } else {
        changes.push({ path: gone.path, state: ChangeState.DELETED });
      }
    }
    for (const add of added) {
      changes.push({ path: add.path, state: stateOf(add.xy) });
    }
    for (const path of conflicted) {
      changes.push({ path, state: ChangeState.CONFLICTED });
    }
    changes.sort(byPath);
    /* what git does not track: each file, or what it ignores, a folder that matches as a whole once */
    const tracked = new Set([...staged.keys(), ...conflicted]);
    const trackedFolders = new Set<string>();
    for (const path of tracked) {
      const names = path.split('/');
      for (let n = 1; n < names.length; n++) {
        trackedFolders.add(names.slice(0, n).join('/'));
      }
    }
    const untracked: string[] = [];
    const walk = async (folder: string): Promise<void> => {
      const names = (await fs.promises.readdir(folder ? `${dir}/${folder}` : dir).catch(() => [] as string[])).sort(
        textOrder,
      );
      for (const name of names) {
        const path = folder ? `${folder}/${name}` : name;
        if (path === '.git' || tracked.has(path)) {
          continue;
        }
        const stats = await fs.promises.lstat(`${dir}/${path}`);
        if (stats.isDirectory()) {
          if (!trackedFolders.has(path) && (await ignored(dir, path + '/'))) {
            if ((await worktreeOf(dir, path)).size) {
              read.ignored.push(path + '/');
            }
          } else {
            await walk(path);
          }
        } else if (await ignored(dir, path)) {
          read.ignored.push(path);
        } else {
          untracked.push(path);
        }
      }
    };
    await walk(within);
    read.changed = [...changes, ...untracked.sort(textOrder).map(path => ({ path, state: ChangeState.UNVERSIONED }))];
    read.ignored.sort(textOrder);
    return read;
  };

  /* the files put in the index in one go: a call for each of them reads the index and writes all of it every time */
  const addAll = async (dir: string, paths: string[]): Promise<void> => {
    if (paths.length) {
      await git.add({ ...at(dir), filepath: paths });
    }
  };

  /* `commit -F <file> [--amend] --only -- <paths>`: what the named files are in the folder is committed, and nothing
     else that is staged; with no file named, what is staged */
  const commitRow = async (
    dir: string,
    file: string,
    amend: boolean,
    paths: string[],
    as?: { name: string; email: string },
  ): Promise<void> => {
    const message = cleaned((await fs.promises.readFile(file, 'utf8')) as string);
    if (!message) {
      return refuse('Aborting commit due to empty commit message.', 1);
    }
    if ((await unmerged(dir)).length) {
      return refuse('error: Committing is not possible because you have unmerged files.', 128);
    }
    const head = await headOf(dir);
    /* the first commit of a repository is on the branch HEAD names, which is not there yet */
    const branch =
      (await branchOf(dir)) ??
      (head
        ? undefined
        : ((await git.currentBranch({ ...at(dir), fullname: false }).catch(letGo('git/browser'))) ?? undefined));
    const previous = head ? await commitOf(dir, head, await shallowOf(dir)) : undefined;
    if (amend && !previous) {
      return refuse('fatal: You have nothing to amend.');
    }
    const committed = await treeFiles(dir, head);
    const index = await indexTree(dir);
    let files: Map<string, Leaf>;
    /* a folder names what git knows below it, as git's pathspec does */
    const known = [...new Set([...committed.keys(), ...index.keys()])];
    const named = paths.flatMap(path =>
      committed.has(path) || index.has(path) ? [path] : known.filter(file => file.startsWith(`${path}/`)),
    );
    if (!paths.length) {
      /* an amended commit that names no file gets another message alone */
      if (!amend) {
        return refuse('fatal: No paths with --include/--only does not make sense.');
      }
      files = committed;
    } else {
      files = new Map(committed);
      for (const path of paths) {
        if (!named.some(file => file === path || file.startsWith(`${path}/`))) {
          return refuse(`error: pathspec '${path}' did not match any file(s) known to git`, 1);
        }
      }
      for (const path of named) {
        const there = await exists(dir, path);
        if (!there) {
          files.delete(path);
        } else {
          const oid = await git.writeBlob({ ...at(dir), blob: await contentOf(dir, path) });
          files.set(path, { mode: worktreeMode(await fs.promises.lstat(`${dir}/${path}`)), oid });
        }
      }
    }
    const tree = await writeTree(dir, files);
    const parents = amend ? (previous as Commit).parents : head ? [head] : [];
    if (!amend && tree === previous?.tree) {
      return refuse('nothing to commit, working tree clean', 1);
    }
    const committer = await person(dir, as);
    const author = amend && !as ? (previous as Commit).author : committer;
    const oid = await makeCommit(dir, tree, parents, message, author, committer);
    const there: string[] = [];
    for (const path of named) {
      if (await exists(dir, path)) {
        there.push(path);
      } else if (index.has(path)) {
        await git.remove({ ...at(dir), filepath: path });
      }
    }
    await addAll(dir, there);
    await pointHead(dir, branch, oid);
  };

  return {
    status: async (dir, [root]) => status(dir, String(root)),
    checkIgnore: async (dir, [paths]) => {
      const found: string[] = [];
      for (const path of paths as string[]) {
        /* a folder that is there is one to git, whether it is asked with a / at its end or without */
        const folder = await fs.promises.stat(`${dir}/${path}`).then(
          about => about.isDirectory(),
          () => false,
        );
        if (await ignored(dir, folder ? `${path}/` : path)) {
          found.push(path);
        }
      }
      return found;
    },
    add: async (dir, [paths]) => {
      const there: string[] = [];
      const gone: string[] = [];
      const index = await indexTree(dir);
      for (const path of paths as string[]) {
        if (await exists(dir, path)) {
          there.push(path);
        } else if (index.has(path)) {
          gone.push(path);
        } else {
          refuse(`fatal: pathspec '${path}' did not match any files`);
        }
      }
      await addAll(dir, there);
      for (const path of gone) {
        await git.remove({ ...at(dir), filepath: path });
      }
    },
    forget: async (dir, [paths]) => {
      const index = await indexTree(dir);
      for (const path of paths as string[]) {
        if (!index.has(path)) {
          refuse(`fatal: pathspec '${path}' did not match any files`);
        }
        await git.remove({ ...at(dir), filepath: path });
      }
    },
    restore: async (dir, [paths]) => {
      const head = await headOf(dir);
      const committed = await treeFiles(dir, head);
      const index = await indexTree(dir);
      for (const path of paths as string[]) {
        if (!committed.has(path) && !index.has(path)) {
          refuse(`error: pathspec '${path}' did not match any file(s) known to git`, 1);
        }
      }
      for (const path of paths as string[]) {
        const leaf = committed.get(path);
        if (leaf) {
          await writeFile(dir, path, leaf);
          await git.add({ ...at(dir), filepath: path });
        } else {
          await git.remove({ ...at(dir), filepath: path });
          await removeFile(dir, path);
        }
      }
    },
    clean: async (dir, [paths]) => {
      const index = await indexTree(dir);
      for (const path of [...(paths as string[])].sort(textOrder)) {
        if (!index.has(path) && (await exists(dir, path)) && !(await ignored(dir, path))) {
          await removeFile(dir, path);
        }
      }
    },
    commit: async (dir, [file, amend, paths]) => commitRow(dir, String(file), Boolean(amend), paths as string[]),
    commitAs: async (dir, [file, name, email, paths, amend]) =>
      commitRow(dir, String(file), Boolean(amend), paths as string[], { name: String(name), email: String(email) }),
  };
}
