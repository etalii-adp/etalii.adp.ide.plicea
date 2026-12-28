/* Merging, cherry-picking and reverting, a conflict resolved, continued or given up, and what the browser's git does
   not do. */
import { ignored as letGo } from '../../log';
import { indexOf } from './index-file';
import { refuse, short, NOT_HERE, NOT_AVAILABLE, type Answering } from './repository';
import type { Repository } from './repository/repository-class';
import type { Work } from './work';
import git from 'isomorphic-git';
import { nth } from '../../platform/present';

/* How the browser's git answers the rows about merges: merge, its conflicts, and how it ends or is called off. */
export function merges(r: Repository, w: Work): Answering {
  const { fs, at, commitOf, commitNamed, headOf, branchOf, reachable } = r;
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
    own,
    readOwn,
    removeOwn,
    markedAsGit,
    conflictWords,
  } = w;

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
          abortOnConflict: false,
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
        await fs.promises.writeFile(own(dir, 'MERGE_HEAD'), `${theirOid}\n`);
        await fs.promises.writeFile(own(dir, 'MERGE_MSG'), message);
        await fs.promises.writeFile(own(dir, 'ORIG_HEAD'), `${head}\n`);
        await markedAsGit(dir, branch);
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
          abortOnConflict: false,
          committer: await person(dir),
        });
        await moveFiles(dir, head, made);
        await pointHead(dir, branch, made);
      } catch (error) {
        if ((error as { code?: string }).code !== 'MergeConflictError') {
          throw error;
        }
        await fs.promises.writeFile(own(dir, 'CHERRY_PICK_HEAD'), `${oid}\n`);
        await fs.promises.writeFile(own(dir, 'MERGE_MSG'), picked.message);
        await markedAsGit(dir, branch, [short(oid), `${short(oid)} (${picked.message.split('\n')[0]})`]);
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
          abortOnConflict: false,
          committer: me,
        });
        await moveFiles(dir, head, made);
        await pointHead(dir, branch, made);
      } catch (error) {
        if ((error as { code?: string }).code !== 'MergeConflictError') {
          throw error;
        }
        await fs.promises.writeFile(own(dir, 'REVERT_HEAD'), `${oid}\n`);
        await fs.promises.writeFile(own(dir, 'MERGE_MSG'), message);
        await markedAsGit(dir, branch, [short(back), `parent of ${short(oid)} (${subject})`]);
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
