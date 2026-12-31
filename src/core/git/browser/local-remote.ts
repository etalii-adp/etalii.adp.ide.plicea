/* A remote that is a repository in the same file system (etalii.adp spec 105, research R2; spec 109, research R8): the
   links of a project to its own repository, and the remote the examples are given beside them. A fetch and a push
   copy the objects the other side lacks, which never change once written, and move the refs as git moves them;
   nothing leaves the browser. It is used for an address that is a folder of the worker's file system, and for no
   other. */
import { ignored as letGo } from '../../log';
import { folderHeld, holdOnly } from './repository/part';
import { refuse } from './repository';
import type { Repository } from './repository/repository-class';
import git from 'isomorphic-git';

/* what localRemote gives */
export interface LocalRemoteMade {
  isRepository: (folder: string) => Promise<boolean>;
  fetchFolder: (dir: string, from: string, remote: string) => Promise<void>;
  cloneFolder: (from: string, into: string) => Promise<void>;
  pushFolder: (
    dir: string,
    address: string,
    to: string,
    branch: string,
    as: string,
    force: boolean,
    follow: boolean,
  ) => Promise<void>;
}

/* Fetching from, cloning and pushing to a repository that is a folder of the same file system. */
export function localRemote(r: Repository): LocalRemoteMade {
  const { fs, cache, at, shallowOf, reachable } = r;

  const isFolder = (path: string) =>
    fs.promises.stat(path).then(
      stats => stats.isDirectory(),
      () => false,
    );
  /* where a folder keeps what git keeps: in its .git, or in itself where it is a repository without files (bare) */
  const keptIn = async (folder: string): Promise<string | undefined> => {
    if (await isFolder(`${folder}/.git`)) {
      return `${folder}/.git`;
    }
    return (await isFolder(`${folder}/objects`)) && (await isFolder(`${folder}/refs`)) ? folder : undefined;
  };
  /* whether a folder holds a repository of its own */
  const isRepository = async (folder: string): Promise<boolean> => !!(await keptIn(folder));
  const there = (gitdir: string) => ({ fs, gitdir, cache });

  /* every file below `from` that is not below `to` yet, copied there: git's objects never change once written */
  const copyMissing = async (from: string, to: string): Promise<void> => {
    await fs.promises.mkdir(to, { recursive: true }).catch(letGo('git/browser'));
    for (const name of await fs.promises.readdir(from)) {
      const [source, target] = [`${from}/${name}`, `${to}/${name}`];
      if ((await fs.promises.stat(source)).isDirectory()) {
        await copyMissing(source, target);
      } else if (
        !(await fs.promises.lstat(target).then(
          () => true,
          () => false,
        ))
      ) {
        await fs.promises.writeFile(target, await fs.promises.readFile(source));
      }
    }
  };
  const notOne = (from: string): never =>
    refuse(
      `fatal: '${from}' does not appear to be a git repository\nfatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.`,
    );

  /* what `git fetch --prune` of a folder of this browser does: its objects, its branches as the remote's, and the tags
     this repository has not */
  const fetchFolder = async (dir: string, from: string, remote: string): Promise<void> => {
    const theirs = (await keptIn(from)) ?? notOne(from);
    await copyMissing(`${theirs}/objects`, `${dir}/.git/objects`);
    /* what the other has no files of, this one has none of either */
    const folder = await folderHeld(fs, theirs);
    if (folder) {
      await holdOnly(fs, dir, folder);
    }
    const shallow = (await fs.promises.readFile(`${theirs}/shallow`, 'utf8').catch(() => '')) as string;
    if (shallow) {
      const known = await shallowOf(dir);
      for (const oid of shallow.split('\n').filter(Boolean)) {
        known.add(oid);
      }
      await fs.promises.writeFile(`${dir}/.git/shallow`, [...known].join('\n') + '\n');
    }
    const branches = new Map<string, string>();
    for (const branch of await git.listBranches({ ...there(theirs) })) {
      branches.set(branch, await git.resolveRef({ ...there(theirs), ref: `refs/heads/${branch}` }));
    }
    for (const branch of await git.listBranches({ ...at(dir), remote })) {
      if (branch !== 'HEAD' && !branches.has(branch)) {
        await git.deleteRef({ ...at(dir), ref: `refs/remotes/${remote}/${branch}` });
      }
    }
    for (const [branch, oid] of branches) {
      await git.writeRef({ ...at(dir), ref: `refs/remotes/${remote}/${branch}`, value: oid, force: true });
    }
    const mine = new Set(await git.listTags({ ...at(dir) }));
    for (const tag of await git.listTags({ ...there(theirs) })) {
      if (!mine.has(tag)) {
        await git.writeRef({
          ...at(dir),
          ref: `refs/tags/${tag}`,
          value: await git.resolveRef({ ...there(theirs), ref: `refs/tags/${tag}`, depth: 1 }),
        });
      }
    }
  };

  /* `clone --no-checkout -- <folder> <into>` of a folder of this browser */
  const cloneFolder = async (from: string, into: string): Promise<void> => {
    const theirs = await keptIn(from);
    if (!theirs) {
      return refuse(`fatal: repository '${from}' does not exist`);
    }
    const branch = await git.currentBranch({ ...there(theirs) });
    await git.init({ fs, dir: into, defaultBranch: branch ?? 'main' });
    await git.addRemote({ fs, dir: into, remote: 'origin', url: from });
    await fetchFolder(into, from, 'origin');
    if (branch) {
      const oid = await git.resolveRef({ fs, dir: into, ref: `refs/remotes/origin/${branch}` });
      await git.writeRef({ fs, dir: into, ref: `refs/heads/${branch}`, value: oid, force: true });
      await git.setConfig({ fs, dir: into, path: `branch.${branch}.remote`, value: 'origin' });
      await git.setConfig({ fs, dir: into, path: `branch.${branch}.merge`, value: `refs/heads/${branch}` });
    }
  };

  /* What `git push [--force-with-lease] <remote> <branch>:<as>` to a folder of this browser does. The remote's branch
     moves where it is behind the one pushed, or, with a lease, where it is still what this repository last saw of it;
     otherwise the push is rejected and nothing changed. A branch that is checked out in the folder pushed to is not
     written over, as git refuses it. */
  const pushFolder = async (
    dir: string,
    address: string,
    to: string,
    branch: string,
    as: string,
    force: boolean,
    follow: boolean,
  ): Promise<void> => {
    const theirs = (await keptIn(address)) ?? notOne(address);
    const name = as || branch;
    const rejected = (why: string, remote = false): never =>
      refuse(
        ` ! [${remote ? 'remote rejected' : 'rejected'}] ${branch} -> ${name} (${why})\nerror: failed to push some refs to '${address}'`,
        1,
      );
    const oid = await git
      .resolveRef({ ...at(dir), ref: `refs/heads/${branch}` })
      .catch(() =>
        refuse(`error: src refspec ${branch} does not match any\nerror: failed to push some refs to '${address}'`, 1),
      );
    const had = await git.resolveRef({ ...there(theirs), ref: `refs/heads/${name}` }).catch(letGo('git/browser'));
    const seen = await git.resolveRef({ ...at(dir), ref: `refs/remotes/${to}/${name}` }).catch(letGo('git/browser'));
    if (had && had !== oid) {
      if (force) {
        if (had !== seen) {
          rejected('stale info');
        }
      } else {
        const known = await git.readCommit({ ...at(dir), oid: had }).then(
          () => true,
          () => false,
        );
        if (!known) {
          rejected('fetch first');
        }
        if (!(await reachable(dir, oid)).has(had)) {
          rejected('non-fast-forward');
        }
      }
    }
    if (had !== oid) {
      const bare = theirs === address;
      if (!bare && (await git.currentBranch({ ...there(theirs) })) === name) {
        rejected('branch is currently checked out', true);
      }
      await copyMissing(`${dir}/.git/objects`, `${theirs}/objects`);
      await git.writeRef({ ...there(theirs), ref: `refs/heads/${name}`, value: oid, force: true });
    }
    await git.writeRef({ ...at(dir), ref: `refs/remotes/${to}/${name}`, value: oid, force: true });
    if (follow) {
      await git.setConfig({ ...at(dir), path: `branch.${branch}.remote`, value: to });
      await git.setConfig({ ...at(dir), path: `branch.${branch}.merge`, value: `refs/heads/${name}` });
    }
  };

  return { isRepository, fetchFolder, cloneFolder, pushFolder };
}
