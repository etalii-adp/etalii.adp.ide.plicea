/* What the questions that change a repository share: who commits, the trees and the commits that are written, the
   files of the folder brought from one commit to another, and what git keeps of a merge that is going on. */
import { ignored as letGo } from '../../log';
import { decoder } from './file-system';
import { indexOf } from './index-file';
import { filesOf, refuse, mode, type Leaf, type Who } from './repository';
import type { Repository } from './repository/repository-class';
import git from 'isomorphic-git';
import { nth } from '../../platform/present';

/* what work gives */
export interface Work {
  person: (dir: string, given?: { name: string; email: string }) => Promise<Who>;
  cleaned: (text: string) => string;
  writeTree: (dir: string, files: Map<string, Leaf>) => Promise<string>;
  indexTree: (dir: string) => Promise<Map<string, Leaf>>;
  treeFiles: (dir: string, commit?: string) => Promise<Map<string, Leaf>>;
  exists: (dir: string, path: string) => Promise<boolean>;
  writeFile: (dir: string, path: string, leaf: Leaf) => Promise<void>;
  removeFile: (dir: string, path: string) => Promise<void>;
  pointHead: (dir: string, branch: string | undefined, oid: string) => Promise<void>;
  moveFiles: (dir: string, from: string | undefined, to: string, force?: boolean) => Promise<void>;
  makeCommit: (
    dir: string,
    tree: string,
    parents: string[],
    message: string,
    author: Who,
    committer: Who,
  ) => Promise<string>;
  unmerged: (dir: string) => Promise<string[]>;
  own: (dir: string, name: string) => string;
  readOwn: (dir: string, name: string) => Promise<string | undefined>;
  removeOwn: (dir: string, ...names: string[]) => Promise<void>;
  markedAsGit: (dir: string, ours: string | undefined, theirs?: [string, string]) => Promise<void>;
  conflictWords: (dir: string) => Promise<string>;
  isWorktree: (dir: string) => Promise<boolean>;
}

/* What the browser's git does to the work tree and the index: who a commit is by, the index's tree, and the files it
   moves or removes. */
export function work(r: Repository): Work {
  const { settings, fs, now, at, commitOf, hashOf } = r;

  /* who a commit is by, now: the name and address of git's configuration, as git takes them */
  const person = async (dir: string, given?: { name: string; email: string }): Promise<Who> => {
    const when = now();
    /* a repository's own identity first, then the browser's own, as git reads its global configuration */
    const name =
      given?.name ??
      ((await git.getConfig({ ...at(dir), path: 'user.name' })) as string | undefined) ??
      settings.identity?.name;
    const email =
      given?.email ??
      ((await git.getConfig({ ...at(dir), path: 'user.email' })) as string | undefined) ??
      settings.identity?.email;
    if (!name || !email) {
      return refuse('Author identity unknown\n\n*** Please tell me who you are.');
    }
    return { name, email, timestamp: Math.floor(when.getTime() / 1000), timezoneOffset: when.getTimezoneOffset() };
  };
  /* a message as `commit -F` keeps it: no blank lines around it, no space at the ends of its lines, one blank line at
     most between paragraphs, and a line break at its end */
  const cleaned = (text: string): string => {
    const lines = text
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map(line => line.trimEnd());
    const kept: string[] = [];
    for (const line of lines) {
      if (line || (kept.length && kept[kept.length - 1])) {
        kept.push(line);
      }
    }
    while (kept.length && !kept[kept.length - 1]) {
      kept.pop();
    }
    return kept.length ? kept.join('\n') + '\n' : '';
  };
  /* a tree written from every file of it by its path */
  const writeTree = async (dir: string, files: Map<string, Leaf>): Promise<string> => {
    const write = async (prefix: string): Promise<string> => {
      const entries = new Map<string, { mode: string; path: string; oid: string; type: 'blob' | 'tree' | 'commit' }>();
      const folders = new Set<string>();
      for (const [path, leaf] of files) {
        if (!path.startsWith(prefix)) {
          continue;
        }
        const rest = path.slice(prefix.length);
        const slash = rest.indexOf('/');
        if (slash >= 0) {
          folders.add(rest.slice(0, slash));
        } else {
          entries.set(rest, {
            mode: mode(leaf.mode),
            path: rest,
            oid: leaf.oid,
            type: leaf.mode === 0o160000 ? 'commit' : 'blob',
          });
        }
      }
      for (const folder of folders) {
        entries.set(folder, { mode: '040000', path: folder, oid: await write(prefix + folder + '/'), type: 'tree' });
      }
      return git.writeTree({ ...at(dir), tree: [...entries.values()] });
    };
    return write('');
  };
  const indexTree = async (dir: string): Promise<Map<string, Leaf>> =>
    new Map(
      (await indexOf(fs, `${dir}/.git`))
        .filter(entry => entry.stage === 0)
        .map(entry => [entry.path, { mode: entry.mode, oid: entry.oid }]),
    );
  const treeFiles = async (dir: string, commit?: string): Promise<Map<string, Leaf>> =>
    commit ? filesOf(at(dir), (await commitOf(dir, commit, new Set())).tree) : new Map<string, Leaf>();
  const exists = (dir: string, path: string) =>
    fs.promises.lstat(`${dir}/${path}`).then(
      () => true,
      () => false,
    );
  const writeFile = async (dir: string, path: string, leaf: Leaf): Promise<void> => {
    const at2 = `${dir}/${path}`;
    await fs.promises.mkdir(at2.slice(0, at2.lastIndexOf('/')), { recursive: true });
    const { blob } = await git.readBlob({ ...at(dir), oid: leaf.oid });
    if (await exists(dir, path)) {
      await fs.promises.unlink(at2);
    }
    if (leaf.mode === 0o120000 && fs.promises.symlink) {
      await fs.promises.symlink(decoder.decode(blob), at2);
    } else {
      await fs.promises.writeFile(at2, blob);
      if (leaf.mode === 0o100755) {
        await fs.promises.chmod?.(at2, 0o700);
      }
    }
  };
  /* a file is gone, and so is every folder it leaves empty */
  const removeFile = async (dir: string, path: string): Promise<void> => {
    if (!(await exists(dir, path))) {
      return;
    }
    await fs.promises.unlink(`${dir}/${path}`);
    const above = (of: string): string => of.slice(0, Math.max(0, of.lastIndexOf('/')));
    for (let folder = above(path); folder; folder = above(folder)) {
      if ((await fs.promises.readdir(`${dir}/${folder}`)).length) {
        break;
      }
      await fs.promises.rmdir(`${dir}/${folder}`);
    }
  };
  /* what HEAD points at is set: a branch, or a commit */
  const pointHead = async (dir: string, branch: string | undefined, oid: string): Promise<void> => {
    if (branch) {
      await git.writeRef({ ...at(dir), ref: `refs/heads/${branch}`, value: oid, force: true });
      await git.writeRef({ ...at(dir), ref: 'HEAD', value: `refs/heads/${branch}`, symbolic: true, force: true });
    } else {
      await git.writeRef({ ...at(dir), ref: 'HEAD', value: oid, force: true });
    }
  };
  /* The files and the index go from one commit to another, as `switch` and a merge do: a file that is the same in both
     is left as it is, changed or not; a file that differs is refused where it has changes of its own, unless `force`. */
  const moveFiles = async (dir: string, from: string | undefined, to: string, force = false): Promise<void> => {
    const before = await treeFiles(dir, from);
    const after = await treeFiles(dir, to);
    const index = await indexTree(dir);
    const touched = [...new Set([...before.keys(), ...after.keys()])].filter(path => {
      const a = before.get(path);
      const b = after.get(path);
      return a?.oid !== b?.oid || a?.mode !== b?.mode;
    });
    if (!force) {
      const blocked: string[] = [];
      for (const path of touched) {
        const committed = before.get(path);
        const staged = index.get(path);
        const there = await exists(dir, path);
        const changed =
          committed?.oid !== staged?.oid ||
          (there ? !committed || (await hashOf(dir, path)) !== committed.oid : !!committed);
        if (changed && !(after.get(path)?.oid === staged?.oid && there && (await hashOf(dir, path)) === staged?.oid)) {
          blocked.push(path);
        }
      }
      if (blocked.length) {
        refuse(
          `error: Your local changes to the following files would be overwritten by checkout:\n${blocked.map(path => `\t${path}`).join('\n')}\nPlease commit your changes or stash them before you switch branches.\nAborting`,
          1,
        );
      }
    }
    for (const path of touched) {
      const leaf = after.get(path);
      if (leaf) {
        await writeFile(dir, path, leaf);
        await git.add({ ...at(dir), filepath: path });
      } else {
        await removeFile(dir, path);
        await git.remove({ ...at(dir), filepath: path });
      }
    }
    if (force) {
      /* what is staged of a file the two commits have the same, and a file in conflict, is taken back as well */
      const staged = await indexOf(fs, `${dir}/.git`);
      for (const path of new Set(staged.map(entry => entry.path))) {
        const leaf = after.get(path);
        const entries = staged.filter(entry => entry.path === path);
        if (!leaf) {
          await git.remove({ ...at(dir), filepath: path });
          await removeFile(dir, path);
        } else if (
          entries.length > 1 ||
          nth(entries, 0).oid !== leaf.oid ||
          !(await exists(dir, path)) ||
          (await hashOf(dir, path)) !== leaf.oid
        ) {
          await writeFile(dir, path, leaf);
          if (entries.length > 1) {
            await git.remove({ ...at(dir), filepath: path });
          }
          await git.add({ ...at(dir), filepath: path });
        }
      }
      for (const [path, leaf] of after) {
        if (!(await exists(dir, path))) {
          await writeFile(dir, path, leaf);
          await git.add({ ...at(dir), filepath: path });
        }
      }
    }
  };
  const makeCommit = async (
    dir: string,
    tree: string,
    parents: string[],
    message: string,
    author: Who,
    committer: Who,
  ): Promise<string> => git.writeCommit({ ...at(dir), commit: { tree, parent: parents, author, committer, message } });
  const unmerged = async (dir: string): Promise<string[]> => [
    ...new Set((await indexOf(fs, `${dir}/.git`)).filter(entry => entry.stage > 0).map(entry => entry.path)),
  ];
  const own = (dir: string, name: string) => `${dir}/.git/${name}`;
  const readOwn = async (dir: string, name: string): Promise<string | undefined> =>
    ((await fs.promises.readFile(own(dir, name), 'utf8').catch(letGo('git/browser'))) as string | undefined)?.trim();
  const removeOwn = async (dir: string, ...names: string[]): Promise<void> => {
    for (const name of names) {
      await fs.promises.unlink(own(dir, name)).catch(letGo('git/browser'));
    }
  };
  /* git marks the side that is checked out HEAD in a conflict, isomorphic-git by its branch */
  const markedAsGit = async (dir: string, ours: string | undefined, theirs?: [string, string]): Promise<void> => {
    const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const path of await unmerged(dir)) {
      if (!(await exists(dir, path))) {
        continue;
      }
      let text = (await fs.promises.readFile(`${dir}/${path}`, 'utf8')) as string;
      if (ours) {
        text = text.replace(new RegExp(`^<<<<<<< ${literal(ours)}$`, 'gm'), '<<<<<<< HEAD');
      }
      if (theirs) {
        text = text.replace(new RegExp(`^>>>>>>> ${literal(theirs[0])}$`, 'gm'), `>>>>>>> ${theirs[1]}`);
      }
      await fs.promises.writeFile(`${dir}/${path}`, text);
    }
  };
  const conflictWords = async (dir: string): Promise<string> =>
    (await unmerged(dir)).map(path => `Auto-merging ${path}\nCONFLICT (content): Merge conflict in ${path}\n`).join('');
  const isWorktree = (dir: string) =>
    fs.promises.lstat(`${dir}/.git`).then(
      stats => stats.isFile(),
      () => false,
    );

  return {
    person,
    cleaned,
    writeTree,
    indexTree,
    treeFiles,
    exists,
    writeFile,
    removeFile,
    pointHead,
    moveFiles,
    makeCommit,
    unmerged,
    own,
    readOwn,
    removeOwn,
    markedAsGit,
    conflictWords,
    isWorktree,
  };
}
