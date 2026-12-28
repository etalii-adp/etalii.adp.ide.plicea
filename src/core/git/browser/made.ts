/* A repository made from commits that are given as the files each brings (etalii.adp spec 109, research R7): what the
   build makes the examples' repository with. Nothing is checked out on the way: the blobs, trees and commits are
   written as they are, with the names and times they are given, so the same commits give the same ids and the same
   bytes wherever it runs. The folder then holds the files of the branch that is checked out, with an index that says
   they are as committed, and a repository without files beside it is its remote. */
import type { Bytes, RunnerFs } from './file-system';
import { writeIndex } from './index-file';
import git from 'isomorphic-git';
import { textOrder } from '../../platform/texts/order';
import { present } from '../../platform/present';

export interface MadeCommit {
  /* the name the others know it by */
  id: string;
  /* the commits it follows, by their names: none for the first, two for a merge */
  parents: string[];
  message: string;
  name: string;
  email: string;
  /* when, in seconds since 1970, in UTC */
  at: number;
  /* what it brings: the content of a path from then on, or null where the path is gone */
  files: Map<string, Bytes | null>;
}
export interface Made {
  commits: MadeCommit[];
  /* the branch that is checked out, and every branch, tag and branch of the remote with the commit it names */
  head: string;
  branches: Record<string, string>;
  tags: Record<string, string>;
  remote: { name: string; folder: string; branches: Record<string, string> };
  /* the branch of the remote each branch follows */
  follows: Record<string, string>;
}

const FILE = 0o100644;

/** Makes the repository in `dir` and its remote; answers the id git has for each commit, by its name. `address` is
    what the repository knows its remote by, where that is not the folder it is made in. */
export async function makeRepository(
  fs: RunnerFs,
  dir: string,
  made: Made,
  address = made.remote.folder,
): Promise<Record<string, string>> {
  const cache = {};
  const at = { fs, dir, cache };
  await fs.promises.mkdir(dir, { recursive: true });
  await git.init({ fs, dir, defaultBranch: made.head });

  const blobs = new Map<Bytes, string>();
  const blob = async (bytes: Bytes): Promise<string> => {
    const known = blobs.get(bytes);
    if (known) {
      return known;
    }
    const oid = await git.writeBlob({ ...at, blob: bytes });
    blobs.set(bytes, oid);
    return oid;
  };
  const tree = async (files: Map<string, Bytes>, prefix = ''): Promise<string> => {
    const entries = new Map<string, { mode: string; path: string; oid: string; type: 'blob' | 'tree' }>();
    const folders = new Set<string>();
    for (const [path, bytes] of files) {
      if (!path.startsWith(prefix)) {
        continue;
      }
      const rest = path.slice(prefix.length);
      const slash = rest.indexOf('/');
      if (slash >= 0) {
        folders.add(rest.slice(0, slash));
      } else {
        entries.set(rest, { mode: '100644', path: rest, oid: await blob(bytes), type: 'blob' });
      }
    }
    for (const folder of folders) {
      entries.set(folder, {
        mode: '040000',
        path: folder,
        oid: await tree(files, prefix + folder + '/'),
        type: 'tree',
      });
    }
    return git.writeTree({ ...at, tree: [...entries.values()] });
  };

  /* the files of a commit: what every commit before it that it follows brought, in the order they are given, then
     its own */
  const byId = new Map(made.commits.map(commit => [commit.id, commit]));
  const behind = new Map<string, Set<string>>();
  const filesOf = new Map<string, Map<string, Bytes>>();
  const oids: Record<string, string> = {};
  for (const commit of made.commits) {
    const before = new Set<string>();
    for (const parent of commit.parents) {
      if (!byId.has(parent) || !behind.has(parent)) {
        throw new Error(`The commit ${commit.id} follows ${parent}, which is not given before it.`);
      }
      before.add(parent);
      for (const one of present(behind.get(parent), 'behind.get(parent)')) {
        before.add(one);
      }
    }
    behind.set(commit.id, before);
    const files = new Map<string, Bytes>();
    for (const one of made.commits) {
      if (one !== commit && !before.has(one.id)) {
        continue;
      }
      for (const [path, bytes] of one.files) {
        if (bytes) {
          files.set(path, bytes);
        } else {
          files.delete(path);
        }
      }
    }
    filesOf.set(commit.id, files);
    const who = { name: commit.name, email: commit.email, timestamp: commit.at, timezoneOffset: 0 };
    oids[commit.id] = await git.writeCommit({
      ...at,
      commit: {
        tree: await tree(files),
        parent: commit.parents.map(parent => present(oids[parent], 'oids[parent]')),
        author: who,
        committer: who,
        message: commit.message.replace(/(?<!\n)\n*$/, '\n'),
      },
    });
  }
  const oidOf = (id: string): string => {
    if (!oids[id]) {
      throw new Error(`No commit is named ${id}.`);
    }
    return oids[id];
  };

  for (const [branch, id] of Object.entries(made.branches)) {
    await git.writeRef({ ...at, ref: `refs/heads/${branch}`, value: oidOf(id), force: true });
  }
  for (const [tag, id] of Object.entries(made.tags)) {
    await git.writeRef({ ...at, ref: `refs/tags/${tag}`, value: oidOf(id), force: true });
  }
  const { remote } = made;
  await git.addRemote({ ...at, remote: remote.name, url: address });
  for (const [branch, id] of Object.entries(remote.branches)) {
    await git.writeRef({ ...at, ref: `refs/remotes/${remote.name}/${branch}`, value: oidOf(id), force: true });
  }
  for (const [branch, followed] of Object.entries(made.follows)) {
    await git.setConfig({ ...at, path: `branch.${branch}.remote`, value: remote.name });
    await git.setConfig({ ...at, path: `branch.${branch}.merge`, value: `refs/heads/${followed}` });
  }

  /* the files of the branch that is checked out, and the index that says they are as committed */
  const checkedOut = filesOf.get(present(made.branches[made.head], 'made.branches[made.head]'));
  if (!checkedOut) {
    throw new Error(`The branch ${made.head} names no commit.`);
  }
  const index: Array<{ path: string; mode: number; oid: string; size: number }> = [];
  for (const [path, bytes] of checkedOut) {
    const file = `${dir}/${path}`;
    await fs.promises.mkdir(file.slice(0, file.lastIndexOf('/')), { recursive: true });
    await fs.promises.writeFile(file, bytes);
    index.push({ path, mode: FILE, oid: await blob(bytes), size: bytes.length });
  }
  await writeIndex(fs, `${dir}/.git`, index);

  /* the remote: a repository without files, with the same objects and its own branches */
  const there = remote.folder;
  await fs.promises.mkdir(`${there}/refs/heads`, { recursive: true });
  await fs.promises.mkdir(`${there}/refs/tags`, { recursive: true });
  await fs.promises.writeFile(`${there}/HEAD`, `ref: refs/heads/${made.head}\n`);
  await fs.promises.writeFile(
    `${there}/config`,
    '[core]\n\trepositoryformatversion = 0\n\tfilemode = true\n\tbare = true\n',
  );
  const copy = async (from: string, to: string): Promise<void> => {
    await fs.promises.mkdir(to, { recursive: true });
    for (const name of (await fs.promises.readdir(from)).sort(textOrder)) {
      const [source, target] = [`${from}/${name}`, `${to}/${name}`];
      if ((await fs.promises.stat(source)).isDirectory()) {
        await copy(source, target);
      } else {
        await fs.promises.writeFile(target, await fs.promises.readFile(source));
      }
    }
  };
  await copy(`${dir}/.git/objects`, `${there}/objects`);
  for (const [branch, id] of Object.entries(remote.branches)) {
    const file = `${there}/refs/heads/${branch}`;
    await fs.promises.mkdir(file.slice(0, file.lastIndexOf('/')), { recursive: true });
    await fs.promises.writeFile(file, `${oidOf(id)}\n`);
  }
  for (const [tag, id] of Object.entries(made.tags)) {
    await fs.promises.writeFile(`${there}/refs/tags/${tag}`, `${oidOf(id)}\n`);
  }
  return oids;
}
