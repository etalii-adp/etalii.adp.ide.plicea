/* Merging, cherry-picking and reverting, a conflict resolved, continued or given up, and what the browser's git does
   not do. */
import { ignored as letGo } from '../../log';
import { indexOf, writeConflict } from './index-file';
import { merged } from '../diff/three-way';
import { decoder, encoder } from './file-system';
import { refuse, sameLeaf, short, type Leaf, NOT_HERE, NOT_AVAILABLE, type Answering } from './repository';
import type { Repository } from './repository/repository-class';
import type { Work } from './work';
import git from 'isomorphic-git';
import { nth } from '../../platform/present';

/* How the browser's git answers the rows about merges: merge, its conflicts, and how it ends or is called off. */
export function merges(r: Repository, w: Work): Answering {
  const { fs, at, commitOf, commitNamed, headOf, branchOf, reachable, hashOf } = r;
  const {
    person,
    cleaned,
    writeTree,
    indexTree,
    writeFile,
    pointHead,
    moveFiles,
    makeCommit,
    unmerged,
    exists,
    treeFiles,
    own,
    readOwn,
    removeOwn,
    conflictWords,
  } = w;

  /* A merge of two commits that stopped at a conflict, laid in the folder as git leaves it: what merged is staged, and
     a file in conflict has the text of both sides and an entry for each. isomorphic-git writes every file of the
     repository for this, also the ones that are not in conflict and the ones that are not held here (part.ts). */
  const layConflict = async (dir: string, head: string, base: string, theirs: string, name: string): Promise<void> => {
    const [was, ours, other] = [await treeFiles(dir, base), await treeFiles(dir, head), await treeFiles(dir, theirs)];
    const read = async (leaf: Leaf | undefined): Promise<string> =>
      leaf ? decoder.decode((await git.readBlob({ ...at(dir), oid: leaf.oid })).blob) : '';
    const files = new Map(ours);
    const conflicts: Array<{ path: string; text: string; sides: Array<[1 | 2 | 3, Leaf | undefined]> }> = [];
    for (const path of new Set([...was.keys(), ...other.keys()])) {
      const [b, o, t] = [was.get(path), ours.get(path), other.get(path)];
      if (sameLeaf(t, b) || sameLeaf(t, o)) {
        continue;
      }
      if (sameLeaf(o, b)) {
        if (t) {
          files.set(path, t);
        } else {
          files.delete(path);
        }
        continue;
      }
      const both =
        o && t
          ? merged(await read(b), await read(o), await read(t), ['HEAD', name])
          : { text: await read(o ?? t), conflicted: true };
      if (o && !both.conflicted) {
        files.set(path, { mode: o.mode, oid: await git.writeBlob({ ...at(dir), blob: encoder.encode(both.text) }) });
      } else {
        conflicts.push({
          path,
          text: both.text,
          sides: [
            [1, b],
            [2, o],
            [3, t],
          ],
        });
      }
    }
    for (const { path } of conflicts) {
      const committed = ours.get(path)?.oid;
      if (((await exists(dir, path)) ? await hashOf(dir, path) : undefined) !== committed) {
        refuse(
          `error: Your local changes to the following files would be overwritten by merge:\n\t${path}\nAborting`,
          1,
        );
      }
    }
    const who = await person(dir);
    /* what merged, as a commit nothing refers to: the files go to it as to any other */
    await moveFiles(dir, head, await makeCommit(dir, await writeTree(dir, files), [head], '', who, who));
    for (const { path, text, sides } of conflicts) {
      const held = sides.flatMap(([stage, leaf]) => (leaf ? [{ stage, leaf }] : []));
      const leaf = nth(held, held.length - 1).leaf;
      await writeFile(dir, path, { ...leaf, oid: await git.writeBlob({ ...at(dir), blob: encoder.encode(text) }) });
      await writeConflict(
        fs,
        `${dir}/.git`,
        path,
        leaf.mode,
        held.map(side => [side.stage, side.leaf.oid]),
      );
    }
  };

  /* `merge`, `cherry-pick` or `revert` with `--abort` or `--continue` */
  const going = async (dir: string, kept: 'MERGE_HEAD' | 'CHERRY_PICK_HEAD' | 'REVERT_HEAD', how: string) => {
    const theirs = await readOwn(dir, kept);
    const what = kept === 'MERGE_HEAD' ? 'merge' : kept === 'CHERRY_PICK_HEAD' ? 'cherry-pick' : 'revert';
    if (!theirs) {
      return refuse(
        kept === 'MERGE_HEAD'
          ? 'fatal: There is no merge to abort (MERGE_HEAD missing).'
          : `error: no cherry-pick or revert in progress\nfatal: ${what} failed`,
      );
    }
    const head = (await headOf(dir)) as string;
    const branch = await branchOf(dir);
    if (how === 'abort') {
      await moveFiles(dir, head, head, true);
      await removeOwn(dir, kept, 'MERGE_MSG');
      return;
    }
    if ((await unmerged(dir)).length) {
      return refuse(
        `error: Committing is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use 'git add/rm <file>'\nfatal: Exiting because of an unresolved conflict.`,
      );
    }
    const message = cleaned((await readOwn(dir, 'MERGE_MSG')) ?? `${what}\n`);
    const tree = await writeTree(dir, await indexTree(dir));
    /* a cherry-pick or a revert that leaves nothing to commit makes no empty commit: git says so, and is still in it */
    if (kept !== 'MERGE_HEAD' && tree === (await git.readCommit({ ...at(dir), oid: head })).commit.tree) {
      return refuse(
        `On branch ${branch}\nYou are currently ${what === 'revert' ? 'reverting' : 'cherry-picking'} commit ${short(theirs)}.\n\nnothing to commit`,
        1,
      );
    }
    const committer = await person(dir);
    const picked = kept === 'CHERRY_PICK_HEAD' ? await commitOf(dir, theirs, new Set()) : undefined;
    const oid = await makeCommit(
      dir,
      tree,
      kept === 'MERGE_HEAD' ? [head, theirs] : [head],
      message,
      picked?.author ?? committer,
      committer,
    );
    await pointHead(dir, branch, oid);
    await removeOwn(dir, kept, 'MERGE_MSG');
  };

  return {
    merge: async (dir, [theirs]) => {
      const head = await headOf(dir);
      const branch = await branchOf(dir);
      const theirOid = await commitNamed(dir, String(theirs));
      if (!head || !branch) {
        return refuse(NOT_HERE, 1);
      }
      const ours = await reachable(dir, head);
      if (ours.has(theirOid)) {
        return;
      }
      const name = String(theirs);
      const what = /^[0-9a-f]{4,40}$/.test(name)
        ? `commit '${name}'`
        : (await git.resolveRef({ ...at(dir), ref: `refs/tags/${name}` }).catch(letGo('git/browser')))
          ? `tag '${name}'`
          : (await git.resolveRef({ ...at(dir), ref: `refs/heads/${name}` }).catch(letGo('git/browser')))
            ? `branch '${name}'`
            : `remote-tracking branch '${name}'`;
      const message = `Merge ${what} into ${branch}\n`;
      if ((await reachable(dir, theirOid)).has(head)) {
        await moveFiles(dir, head, theirOid);
        await pointHead(dir, branch, theirOid);
        await git.writeRef({ ...at(dir), ref: 'ORIG_HEAD', value: head, force: true });
        return;
      }
      const author = await person(dir);
      try {
        const done = await git.merge({
          ...at(dir),
          ours: branch,
          theirs: name,
          noUpdateBranch: true,
          fastForward: false,
          message,
          author,
          committer: author,
        });
        await moveFiles(dir, head, done.oid as string);
        await pointHead(dir, branch, done.oid as string);
        await git.writeRef({ ...at(dir), ref: 'ORIG_HEAD', value: head, force: true });
      } catch (error) {
        if ((error as { code?: string }).code !== 'MergeConflictError') {
          throw error;
        }
        const bases = (await git.findMergeBase({ ...at(dir), oids: [head, theirOid] })) as string[];
        await layConflict(dir, head, nth(bases, 0), theirOid, name);
        await fs.promises.writeFile(own(dir, 'MERGE_HEAD'), `${theirOid}\n`);
        await fs.promises.writeFile(own(dir, 'MERGE_MSG'), message);
        await fs.promises.writeFile(own(dir, 'ORIG_HEAD'), `${head}\n`);
        return refuse(
          `${await conflictWords(dir)}Automatic merge failed; fix conflicts and then commit the result.`,
          1,
        );
      }
    },
    mergeGoing: async (dir, [how]) => going(dir, 'MERGE_HEAD', String(how)),
    cherryPick: async (dir, [hash]) => {
      const head = await headOf(dir);
      const branch = await branchOf(dir);
      const oid = await commitNamed(dir, String(hash));
      if (!head) {
        return refuse(NOT_HERE, 1);
      }
      const picked = await commitOf(dir, oid, new Set());
      try {
        const made = await git.cherryPick({
          ...at(dir),
          oid,
          noUpdateBranch: true,
          committer: await person(dir),
        });
        await moveFiles(dir, head, made);
        await pointHead(dir, branch, made);
      } catch (error) {
        if ((error as { code?: string }).code !== 'MergeConflictError') {
          throw error;
        }
        await layConflict(dir, head, nth(picked.parents, 0), oid, `${short(oid)} (${picked.message.split('\n')[0]})`);
        await fs.promises.writeFile(own(dir, 'CHERRY_PICK_HEAD'), `${oid}\n`);
        await fs.promises.writeFile(own(dir, 'MERGE_MSG'), picked.message);
        return refuse(
          `error: could not apply ${short(oid)}... ${picked.message.split('\n')[0]}\nhint: After resolving the conflicts, mark them with\nhint: "git add/rm <pathspec>", then run\nhint: "git cherry-pick --continue".`,
          1,
        );
      }
    },
    cherryPickGoing: async (dir, [how]) => going(dir, 'CHERRY_PICK_HEAD', String(how)),
    /* isomorphic-git has no revert: a commit that turns the reverted one's tree back into its parent's, made on top of
       the reverted one, is cherry-picked instead, which is the same three-way merge (the reverted commit as base, what
       is checked out as ours, its parent as theirs), by the person who reverts */
    revert: async (dir, [hash]) => {
      const head = await headOf(dir);
      const branch = await branchOf(dir);
      const oid = await commitNamed(dir, String(hash));
      if (!head) {
        return refuse(NOT_HERE, 1);
      }
      const { commit } = await git.readCommit({ ...at(dir), oid });
      if (commit.parent.length > 1) {
        return refuse(`error: commit ${oid} is a merge but no -m option was given.`, 1);
      }
      if (!commit.parent.length) {
        return refuse(NOT_HERE, 1);
      }
      const { commit: parent } = await git.readCommit({ ...at(dir), oid: nth(commit.parent, 0) });
      const me = await person(dir);
      const subject = commit.message.split('\n')[0];
      const message = `Revert "${subject}"\n\nThis reverts commit ${oid}.\n`;
      const back = await makeCommit(dir, parent.tree, [oid], message, me, me);
      try {
        const made = await git.cherryPick({
          ...at(dir),
          oid: back,
          noUpdateBranch: true,
          committer: me,
        });
        await moveFiles(dir, head, made);
        await pointHead(dir, branch, made);
      } catch (error) {
        if ((error as { code?: string }).code !== 'MergeConflictError') {
          throw error;
        }
        await layConflict(dir, head, oid, back, `parent of ${short(oid)} (${subject})`);
        await fs.promises.writeFile(own(dir, 'REVERT_HEAD'), `${oid}\n`);
        await fs.promises.writeFile(own(dir, 'MERGE_MSG'), message);
        return refuse(
          `error: could not revert ${short(oid)}... ${subject}\nhint: After resolving the conflicts, mark them with\nhint: "git add/rm <pathspec>", then run\nhint: "git revert --continue".`,
          1,
        );
      }
    },
    revertGoing: async (dir, [how]) => going(dir, 'REVERT_HEAD', String(how)),
    resolveWith: async (dir, [side, file]) => {
      const stage = side === 'ours' ? 2 : 3;
      const entry = (await indexOf(fs, `${dir}/.git`)).find(found => found.path === file && found.stage === stage);
      if (!entry) {
        return refuse(`error: path '${String(file)}' does not have ${side === 'ours' ? 'our' : 'their'} version`, 1);
      }
      await writeFile(dir, String(file), { mode: entry.mode, oid: entry.oid });
    },
    ...Object.fromEntries(NOT_AVAILABLE.map(name => [name, () => refuse(NOT_HERE, 1)])),
  };
}
