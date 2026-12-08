/* The steps more than one part of the git store takes: setting the changes aside and bringing them back, updating
   the project, pushing it, and what a commit and the middle of a merge are. Each part is handed them with the
   context (context.ts). */
import { methodName, Refused } from '../../storage/backend';
import type { Call } from '../../service/backends/common/server/core';
import { ChangeState, Git, RefKind } from '../../storage/gen/adp/storage/v1/git_pb';
import { newShortGuid } from '../../storage/ids';
import { REJECTED } from '../../storage/changes';
import { inFull, plural } from '../../storage/text';
import type { Account } from '../../service/workspace/accounts';
import { listOf, move } from '../program/changelists';
import { readCommit } from '../program/log';
import { isProtected, missing, push, targetOf, type Target } from '../program/push';
import { shelve, shelvedOf, unshelve, type Shelved, type Unshelved } from '../program/shelf';
import type { Changed, RootRead } from '../program/status';
import { commitsOf, fetch, filesBetween, lostByReset, take, type Taking } from '../program/update';
import type { Opened } from '../../service/workspace/stores/opened';
import {
  type UpdateInfo,
  type CommitInit,
  type CommitFileInit,
  BY_GIT,
  SHORT,
  NO_REMOTE,
  NO_UPSTREAM,
  MIDDLE,
  stoppedAt,
  pathsOf,
  commitOf,
  type LinkedRoot,
  listed,
  fileOf,
  type GitBase,
} from './context';

export function gitSteps(context: GitBase) {
  const { workspace, listsOf, shelfOf, tell, fileUnder, now, byGit } = context;
  /* Sets changes aside under a name: null where there was nothing in them. Whoever calls it tells what that changed
     in the project. */
  const setAside = async (
    opened: Opened,
    account: Account,
    files: readonly Changed[],
    name: string,
  ): Promise<Shelved | null> => {
    const { disk, git } = opened;
    const kept = shelfOf(disk.id);
    const id = newShortGuid();
    const shelved = await byGit(() => shelve(git.repository, git.root, files, kept.patches(account.id, id)));
    if (!shelved.length) return null;
    const one: Shelved = { id, name, at: new Date().toISOString(), deleted: false, files: shelved };
    await kept.change(account.id, shelf => {
      shelf.shelved.unshift(one);
    });
    return one;
  };
  /* Brings files of a shelved change back, all of them where none is named, into a changelist where one is named.
     With `off`, what came back is taken off the shelf: a shelved change that came back whole is listed as deleted,
     with its files, so that it can be restored. Whoever calls it tells what that changed in the project. */
  const bringBack = async (
    opened: Opened,
    account: Account,
    id: string,
    paths: readonly string[],
    changelist: string,
    off: boolean,
  ): Promise<Unshelved> => {
    const { disk, git } = opened;
    const kept = shelfOf(disk.id);
    const one = shelvedOf(await kept.of(account.id), id);
    const asked = paths.length ? one.files.filter(file => paths.includes(file.path)) : one.files;
    if (!asked.length) throw new Refused('invalid', 'Select at least one file to unshelve.');
    const lists = await listsOf(disk.id).of(account.id);
    if (changelist && !lists.changelists.some(list => list.id === changelist))
      throw new Refused('unknown', 'That changelist is not there any more.');
    const done = await byGit(() => unshelve(git.repository, kept.patches(account.id, one.id), asked));
    if (!done.applied.length) return done;
    if (changelist)
      await listsOf(disk.id).change(account.id, mine =>
        move(
          mine,
          done.applied.map(file => file.path),
          changelist,
        ),
      );
    if (off) {
      const left = one.files.filter(file => !done.applied.includes(file));
      await kept.change(account.id, shelf => {
        const now = shelvedOf(shelf, one.id);
        if (left.length) now.files = left;
        else now.deleted = true;
      });
      if (left.length)
        await kept.forget(
          account.id,
          one.id,
          done.applied.map(file => file.patch),
        );
    }
    return done;
  };
  /* what bringing files back came to, in words: the conflicts, and what stays on the shelf with git's words for it */
  const cameBack = (done: Unshelved): string => {
    const conflicts = done.conflicts.length
      ? `, with conflicts in ${done.conflicts.map(file => file.path).join(', ')}`
      : '';
    const failed = done.failed.length
      ? `. ${plural(done.failed.length, 'file')} could not be brought back and ${done.failed.length === 1 ? 'stays' : 'stay'} on the shelf: ${done.failed[0].words}`
      : '';
    return conflicts + failed;
  };
  const hasRemote = (state: RootRead): boolean => state.refs.some(ref => ref.kind === RefKind.REMOTE);
  /* The changes of the project that are not committed, set aside on the shelf before something moves the files of the
     repository: a shelved change for each changelist they are in, under a name that says before what. What it
     answers puts them back into their changelists, and tells every window what is another now. */
  async function changesAside(
    opened: Opened,
    account: Account,
    call: Call,
    before: RootRead,
    what: string,
  ): Promise<{
    /* the names of the shelved changes */
    names: string[];
    /* the paths that are another by now; what the caller moves is added to them */
    touched: Set<string>;
    /* puts what was set aside back, and says in words what did not come back as it was */
    back: () => Promise<string>;
    /* tells every window what is another now: in the files, and in what git says */
    told: () => Promise<RootRead>;
  }> {
    const { disk, git } = opened;
    const lists = await listsOf(disk.id).of(account.id);
    const perList = new Map<string, Changed[]>();
    for (const change of before.changed)
      if (change.state !== ChangeState.UNVERSIONED) {
        const list = listOf(lists, change.path);
        perList.set(list, [...(perList.get(list) ?? []), change]);
      }
    const at = inFull(new Date(workspace.clock.now()));
    const aside: { shelved: Shelved; list: string }[] = [];
    const touched = new Set<string>();
    for (const [list, changes] of perList) {
      const name = lists.changelists.find(one => one.id === list)?.name ?? 'Changes';
      const shelved = await setAside(opened, account, changes, `Uncommitted changes before ${what} at ${at} [${name}]`);
      if (shelved) aside.push({ shelved, list });
      for (const path of shelved?.files.flatMap(pathsOf) ?? []) touched.add(path);
    }
    const back = async (): Promise<string> => {
      const words: string[] = [];
      for (const { shelved, list } of aside) {
        const stillThere = lists.changelists.some(one => one.id === list);
        const done = await bringBack(opened, account, shelved.id, [], stillThere ? list : '', true);
        const said = cameBack(done);
        if (said) words.push(`Your uncommitted changes came back${said}`);
      }
      return words.length ? '. ' + words.join('. ') : '';
    };
    const told = async (): Promise<RootRead> => {
      await workspace.opened.changed(disk.id, touched, call);
      const state = await git.settled();
      await tell(opened, call);
      return state;
    };
    return { names: aside.map(one => one.shelved.name), touched, back, told };
  }
  const upToDate = ({ link, followed }: LinkedRoot): string => `${link.found.name} is up to date with ${followed.ref}`;
  /* Updates linked repositories: the remote of each is asked once, and the work tree of the branch its link follows
     is brought to where that branch stands now. Answers in words what is another, with the commits that came in and
     the files of each link they changed, and the refusals of those whose remote could not be asked. */
  async function updateLinked(
    opened: Opened,
    roots: readonly LinkedRoot[],
    call: Call,
  ): Promise<{ words: string[]; files: CommitFileInit[]; commits: CommitInit[]; refused: Refused[] }> {
    const { disk } = opened;
    const words: string[] = [];
    const files: CommitFileInit[] = [];
    const commits: CommitInit[] = [];
    const refused: Refused[] = [];
    const changed = new Set<string>();
    const moved: { tree: string; before: string; after: string; links: LinkedRoot[] }[] = [];
    /* links that follow the same branch of the same repository read one work tree, which is updated once */
    const trees = new Map<string, LinkedRoot[]>();
    for (const root of roots) trees.set(root.followed.tree, [...(trees.get(root.followed.tree) ?? []), root]);
    await disk.updating(async () => {
      for (const [tree, links] of trees) {
        const names = listed(links.map(one => one.link.found.name));
        try {
          const { before, after, ref, paths } = await disk.update(links[0].link);
          for (const path of paths) changed.add(path);
          if (before === after) continue;
          words.push(`${names} ${links.length === 1 ? 'is' : 'are'} updated to ${after.slice(0, SHORT)} of ${ref}`);
          if (before) moved.push({ tree, before, after, links });
        } catch (error) {
          if (!(error instanceof Refused)) throw error;
          refused.push(new Refused(error.code, `${names} could not be updated: ${error.message}`));
        }
      }
    });
    /* what git says of them is told with the links that are read anew; a file that came in is of the item it is of
       once they were */
    if (changed.size) await workspace.opened.changed(disk.id, changed, call);
    await disk.levelsRead();
    for (const { tree, before, after, links } of moved) {
      commits.push(...(await byGit(() => commitsOf(tree, before, after))).map(commit => commitOf(commit)));
      for (const { link, followed } of links)
        for (const file of await byGit(() => filesBetween(tree, before, after, followed.root)))
          files.push(fileUnder(disk, link, file));
    }
    return { words, files, commits, refused };
  }
  const updateOwn = async (opened: Opened, account: Account, how: Taking, call: Call): Promise<UpdateInfo> => {
    const { disk, git } = opened;
    const first = await now(opened);
    const middle = MIDDLE[first.operation];
    if (middle)
      throw new Refused(
        'invalid',
        `The repository is in the middle of ${middle}: conclude or abort it before the project is updated.`,
      );
    if (!first.branch) throw new Refused('invalid', 'No branch is checked out: there is nothing to update.');
    await byGit(() => fetch(git.repository));
    const before = await now(opened);
    const { branch, upstream } = before;
    const theirs = before.refs.find(ref => ref.kind === RefKind.REMOTE && ref.name === upstream);
    if (!theirs) {
      await tell(opened, call);
      if (upstream)
        throw new Refused(NO_UPSTREAM, `${upstream}, which ${branch} follows, is not on the remote any more.`);
      if (!hasRemote(before))
        throw new Refused(NO_REMOTE, 'This repository has no remote: there is nothing to update from.');
      throw new Refused(
        NO_UPSTREAM,
        `${branch} follows no branch of a remote, so there is nothing to update it from. Push it, and it follows the branch the push makes.`,
        'Push',
        methodName(Git.method.push),
      );
    }
    const gone = how === 'reset' ? before.ahead : 0;
    if (!before.behind && !gone) {
      await tell(opened, call);
      return { message: 'All files are up to date' };
    }
    const conflicted = before.changed.find(change => change.state === ChangeState.CONFLICTED);
    if (conflicted)
      throw new Refused('invalid', `${conflicted.path} is in conflict: resolve it before the project is updated.`);
    const commits = await byGit(() => commitsOf(git.repository, branch, upstream));

    const { names, touched, back, told } = await changesAside(opened, account, call, before, 'Update');

    try {
      if (how === 'reset') {
        const lost = await byGit(() => lostByReset(git.repository, before.head, theirs.full));
        if (lost.length)
          throw new Refused(
            'invalid',
            `A reset would lose ${lost.length === 1 ? 'a file' : 'files'} of the repository that ${lost.length === 1 ? 'is' : 'are'} changed and not committed: ${lost.join(', ')}. Commit or remove ${lost.length === 1 ? 'it' : 'them'} first.`,
          );
      }
      await byGit(() => take(git.repository, how, upstream, theirs.full));
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      /* what may be another in the files by now is everything between the two branches */
      for (const file of await filesBetween(git.repository, before.head, theirs.full, git.root).catch(() => []))
        for (const path of pathsOf(file)) touched.add(path);
      const state = await git.settled();
      if (!MIDDLE[state.operation]) {
        /* git refused: everything is as it was, and its own words say why */
        await back();
        await told();
        throw error;
      }
      await told();
      return {
        message: stoppedAt(how === 'merge' ? 'merge' : 'rebase', branch, upstream, state, names),
        commits: commits.map(commit => commitOf(commit)),
      };
    }

    const after = await git.settled();
    const files = await byGit(() => filesBetween(git.repository, before.head, after.head, git.root));
    for (const file of files) for (const path of pathsOf(file)) touched.add(path);
    const cameBackAs = await back();
    await told();
    await disk.levelsRead();
    return {
      message:
        (gone
          ? `${branch} is as ${upstream} has it: ${plural(gone, 'commit')} that ${gone === 1 ? 'was' : 'were'} not pushed ${gone === 1 ? 'is' : 'are'} gone`
          : files.length
            ? `${plural(files.length, 'file')} updated in ${plural(commits.length, 'commit')}`
            : `No file of this project is another in ${plural(commits.length, 'commit')}`) + cameBackAs,
      files: files.map(file => fileOf(disk, file)),
      commits: commits.map(commit => commitOf(commit)),
    };
  };
  /* where a push of the branch that is checked out goes */
  const pushing = (state: RootRead): Target => {
    if (!state.branch) throw new Refused('invalid', 'No branch is checked out: there is nothing to push.');
    return targetOf(state);
  };
  /* where a push can go at all: a repository with no remote is told to define one (FR-015) */
  const sendable = (state: RootRead): Target => {
    if (!state.remotes.length)
      throw new Refused('invalid', 'This repository has no remote yet: define one to push to.');
    return pushing(state);
  };
  /* Sends the branch that is checked out, and says in words what went. A push the remote took none of because it has
     commits that are not here is told apart from any other refusal, for which the remote's own words are the answer:
     the remote is asked what it has, as a fetch does, and where that is more than is here the push is "rejected". A
     push that writes over is not asked again that way: a fetch would make its lease good. */
  async function send(opened: Opened, call: Call, force: boolean): Promise<{ message: string; tracking: string }> {
    const { git } = opened;
    const state = await now(opened);
    const target = sendable(state);
    const { tracking } = target;
    if (force && isProtected(target.branch))
      throw new Refused('invalid', `${target.branch} is a protected branch: it is not force pushed.`);
    const ahead = target.exists ? (await byGit(() => commitsOf(git.repository, tracking, state.branch))).length : 0;
    const over = force && target.exists ? await byGit(() => missing(git.repository, state, target)) : 0;
    if (target.exists && !ahead && !over) return { message: 'Everything is up to date', tracking };
    try {
      await byGit(() => push(git.repository, state, target, force));
    } catch (error) {
      if (!(error instanceof Refused) || error.code !== BY_GIT || force) {
        await git.settled();
        await tell(opened, call);
        throw error;
      }
      const fetched = await fetch(git.repository).then(
        () => true,
        () => false,
      );
      const after = await git.settled();
      await tell(opened, call);
      const there = fetched && after.refs.some(ref => ref.kind === RefKind.REMOTE && ref.name === tracking);
      const behind = there ? await missing(git.repository, after, target).catch(() => 0) : 0;
      if (!behind) throw error;
      throw new Refused(
        REJECTED,
        `Push of ${state.branch} was rejected: ${tracking} has ${plural(behind, 'commit')} that ${behind === 1 ? 'is' : 'are'} not here. Remote changes need to be merged before pushing.`,
        'Update Project',
        methodName(Git.method.update),
      );
    }
    await git.settled();
    await tell(opened, call);
    return {
      message: force
        ? `Force pushed ${state.branch} to ${tracking}`
        : target.exists
          ? `Pushed ${plural(ahead, 'commit')} to ${tracking}`
          : `Pushed ${state.branch} to new branch ${tracking}`,
      tracking,
    };
  }
  /* nothing moves the branch while the repository is in the middle of something */
  const notInTheMiddle = (state: RootRead, before: string): void => {
    const middle = MIDDLE[state.operation];
    if (middle)
      throw new Refused(
        'invalid',
        `The repository is in the middle of ${middle}: conclude or abort it before ${before}.`,
      );
  };
  /* a commit with its whole message, the files of the project it changed and the branches that have it */
  const commitAt = async (
    opened: Opened,
    hash: string,
  ): Promise<NonNullable<Awaited<ReturnType<typeof readCommit>>>> => {
    const found = await byGit(() => readCommit(opened.git.repository, hash.trim(), opened.git.root));
    if (!found) throw new Refused('unknown', `There is no commit ${hash} here.`);
    return found;
  };
  return {
    setAside,
    bringBack,
    cameBack,
    hasRemote,
    changesAside,
    upToDate,
    updateLinked,
    updateOwn,
    pushing,
    send,
    notInTheMiddle,
    commitAt,
  };
}
/* what every part of the git store is handed: the context and the steps */
export type GitContext = GitBase & ReturnType<typeof gitSteps>;
