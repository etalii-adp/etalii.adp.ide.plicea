/* The questions that make, switch, rename and delete branches, and move one to another commit. */
import { ignored as letGo } from '../../log';
import { changeIndex, type IndexChange } from './index-file';
import { folderHeld, outsideOf } from './repository/part';
import { refuse, sameLeaf, type Answering } from './repository';
import type { Repository } from './repository/repository-class';
import type { Work } from './work';
import git from 'isomorphic-git';
import { asText } from '../../platform/texts/as-text';
import { nonEmpty } from '../../platform/present';

/* How the browser's git answers the rows about branches: make, switch, rename and delete them. */
export function branches(r: Repository, w: Work): Answering {
  const { fs, cache, at, commitNamed, headOf, branchOf, reachable, upstreamOf } = r;
  const { indexTree, treeFiles, pointHead, moveFiles, isWorktree } = w;

  return {
    branch: async (dir, [name, from]) => {
      const oid = from ? await commitNamed(dir, asText(from)) : await headOf(dir);
      if (!oid) {
        return refuse(`fatal: not a valid object name: '${(await branchOf(dir)) ?? 'HEAD'}'`);
      }
      if (await git.resolveRef({ ...at(dir), ref: `refs/heads/${String(name)}` }).catch(letGo('git/browser'))) {
        return refuse(`fatal: a branch named '${String(name)}' already exists`);
      }
      await git.writeRef({ ...at(dir), ref: `refs/heads/${String(name)}`, value: oid });
    },
    switch: async (dir, [name]) => {
      const oid = await git.resolveRef({ ...at(dir), ref: `refs/heads/${String(name)}` }).catch(letGo('git/browser'));
      const branch = String(name);
      if (!oid) {
        /* a branch of a remote of the same name is followed by a new branch, as git does */
        const remotes = await git.listRemotes({ ...at(dir) });
        for (const remote of remotes) {
          const theirs = await git
            .resolveRef({ ...at(dir), ref: `refs/remotes/${remote.remote}/${branch}` })
            .catch(letGo('git/browser'));
          if (!theirs) {
            continue;
          }
          await moveFiles(dir, await headOf(dir), theirs);
          await git.writeRef({ ...at(dir), ref: `refs/heads/${branch}`, value: theirs });
          await git.setConfig({ ...at(dir), path: `branch.${branch}.remote`, value: remote.remote });
          await git.setConfig({ ...at(dir), path: `branch.${branch}.merge`, value: `refs/heads/${branch}` });
          await pointHead(dir, branch, theirs);
          return;
        }
        return refuse(`fatal: invalid reference: ${branch}`);
      }
      await moveFiles(dir, await headOf(dir), oid);
      await pointHead(dir, branch, oid);
    },
    switchDetached: async (dir, [rev]) => {
      if (await isWorktree(dir)) {
        const gitdir = (/^gitdir: (.+)$/m.exec((await fs.promises.readFile(`${dir}/.git`, 'utf8')) as string) ?? [])[1];
        const oid = await git.resolveRef({ fs, dir, gitdir, ref: String(rev) }).catch(() => String(rev));
        /* the files of one folder where the repository holds no others: its own folder is two above the work tree's */
        const folder = await folderHeld(fs, `${gitdir}/../..`);
        await git.checkout({
          fs,
          dir,
          gitdir,
          ref: oid,
          force: true,
          cache,
          ...(folder ? { filepaths: [folder] } : {}),
        });
        return;
      }
      const oid = await commitNamed(dir, String(rev));
      await moveFiles(dir, await headOf(dir), oid);
      await pointHead(dir, undefined, oid);
    },
    branchRename: async (dir, [from, to]) => {
      const [a, b] = [String(from), String(to)];
      if (!(await git.resolveRef({ ...at(dir), ref: `refs/heads/${a}` }).catch(letGo('git/browser')))) {
        return refuse(`error: refname refs/heads/${a} not found\nfatal: branch rename failed`);
      }
      if (await git.resolveRef({ ...at(dir), ref: `refs/heads/${b}` }).catch(letGo('git/browser'))) {
        return refuse(`fatal: a branch named '${b}' already exists`);
      }
      await git.renameBranch({ ...at(dir), oldref: a, ref: b });
      for (const key of ['remote', 'merge']) {
        const value = (await git.getConfig({ ...at(dir), path: `branch.${a}.${key}` })) as string | undefined;
        if (value === undefined) {
          continue;
        }
        await git.setConfig({ ...at(dir), path: `branch.${b}.${key}`, value });
        await git.setConfig({ ...at(dir), path: `branch.${a}.${key}`, value: undefined });
      }
    },
    branchDelete: async (dir, [name, unmergedToo]) => {
      const branch = String(name);
      const oid = await git.resolveRef({ ...at(dir), ref: `refs/heads/${branch}` }).catch(letGo('git/browser'));
      if (!oid) {
        return refuse(`error: branch '${branch}' not found`, 1);
      }
      if ((await branchOf(dir)) === branch) {
        return refuse(`error: cannot delete branch '${branch}' used by worktree at '${dir}'`, 1);
      }
      if (!unmergedToo) {
        const upstream = await upstreamOf(dir, branch);
        const against =
          nonEmpty(upstream && (await git.resolveRef({ ...at(dir), ref: upstream.ref }).catch(letGo('git/browser')))) ??
          (await headOf(dir));
        if (!against || !(await reachable(dir, against)).has(oid)) {
          return refuse(
            `error: the branch '${branch}' is not fully merged\nhint: If you are sure you want to delete it, run 'git branch -D ${branch}'`,
            1,
          );
        }
      }
      await git.deleteBranch({ ...at(dir), ref: branch });
      for (const key of ['remote', 'merge']) {
        if ((await git.getConfig({ ...at(dir), path: `branch.${branch}.${key}` })) !== undefined) {
          await git.setConfig({ ...at(dir), path: `branch.${branch}.${key}`, value: undefined });
        }
      }
    },
    reset: async (dir, [how, rev]) => {
      const oid = await commitNamed(dir, String(rev));
      const head = await headOf(dir);
      const branch = await branchOf(dir);
      if (how === 'hard') {
        await moveFiles(dir, head, oid, true);
      } else if (how === 'mixed') {
        const after = await treeFiles(dir, oid);
        const index = await indexTree(dir);
        const outside = await outsideOf(fs, `${dir}/.git`);
        const elsewhere = new Map<string, IndexChange | undefined>();
        /* only what the index has otherwise: each call of resetIndex reads and writes the whole index */
        for (const path of new Set([...index.keys(), ...after.keys()])) {
          const [has, gets] = [index.get(path), after.get(path)];
          if (sameLeaf(has, gets)) {
            continue;
          }
          if (outside(path)) {
            elsewhere.set(path, gets && { ...gets, skip: true });
          } else {
            await git.resetIndex({ ...at(dir), filepath: path, ref: oid });
          }
        }
        if (elsewhere.size) {
          await changeIndex(fs, `${dir}/.git`, elsewhere);
        }
      }
      if (head) {
        await git.writeRef({ ...at(dir), ref: 'ORIG_HEAD', value: head, force: true });
      }
      await pointHead(dir, branch, oid);
    },
  };
}
