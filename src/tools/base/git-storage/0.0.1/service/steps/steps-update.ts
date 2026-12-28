/* Updating a project: its own repository, by a merge or a rebase with its changes set aside, and the repositories
   its links follow (steps.ts hands them to every part of the git store). */
import { methodName, Refused, plural } from '../../../../../ide/ide-hierarchy/0.0.1/service/public';
import { ChangeState, Git, RefKind } from '../../../../../../core/storage/gen/adp/storage/v1/git_pb';
import {
  type RootRead,
  commitsOf,
  fetch,
  filesBetween,
  lostByReset,
  take,
  type Taking,
} from '../../../../../ide/ide-git/0.0.1/service/public';
import {
  type UpdateInfo,
  type CommitInit,
  type CommitFileInit,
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
} from '../context';

import type { asideSteps } from './steps-aside';
import type { Account, Call, Opened } from '../host';
import { nth } from '../../../../../../core/platform/present';

/* what updateSteps gives */
export interface UpdateStepsMade {
  hasRemote: (state: RootRead) => boolean;
  upToDate: (given: LinkedRoot) => string;
  updateLinked: (
    opened: Opened,
    roots: readonly LinkedRoot[],
    call: Call,
  ) => Promise<{ words: string[]; files: CommitFileInit[]; commits: CommitInit[]; refused: Refused[] }>;
  updateOwn: (opened: Opened, account: Account, how: Taking, call: Call) => Promise<UpdateInfo>;
}

/* The steps of git that update a project from its remote, which several calls share. */
export function updateSteps(
  context: GitBase,
  { changesAside }: Pick<ReturnType<typeof asideSteps>, 'changesAside'>,
): UpdateStepsMade {
  const { workspace, tell, fileUnder, now, byGit } = context;
  const hasRemote = (state: RootRead): boolean => state.refs.some(ref => ref.kind === RefKind.REMOTE);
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
    const moved: Array<{ tree: string; before: string; after: string; links: LinkedRoot[] }> = [];
    /* links that follow the same branch of the same repository read one work tree, which is updated once */
    const trees = new Map<string, LinkedRoot[]>();
    for (const root of roots) {
      trees.set(root.followed.tree, [...(trees.get(root.followed.tree) ?? []), root]);
    }
    await disk.updating(async () => {
      for (const [tree, links] of trees) {
        const names = listed(links.map(one => one.link.found.name));
        try {
          const { before, after, ref, paths } = await disk.update(nth(links, 0).link);
          for (const path of paths) {
            changed.add(path);
          }
          if (before === after) {
            continue;
          }
          words.push(`${names} ${links.length === 1 ? 'is' : 'are'} updated to ${after.slice(0, SHORT)} of ${ref}`);
          if (before) {
            moved.push({ tree, before, after, links });
          }
        } catch (error) {
          if (!(error instanceof Refused)) {
            throw error;
          }
          refused.push(new Refused(error.code, `${names} could not be updated: ${error.message}`));
        }
      }
    });
    /* what git says of them is told with the links that are read anew; a file that came in is of the item it is of
       once they were */
    if (changed.size) {
      await workspace.opened.changed(disk.id, changed, call);
    }
    await disk.levelsRead();
    for (const { tree, before, after, links } of moved) {
      commits.push(...(await byGit(() => commitsOf(tree, before, after))).map(commit => commitOf(commit)));
      for (const { link, followed } of links) {
        for (const file of await byGit(() => filesBetween(tree, before, after, followed.root))) {
          files.push(fileUnder(disk, link, file));
        }
      }
    }
    return { words, files, commits, refused };
  }
  const updateOwn = async (opened: Opened, account: Account, how: Taking, call: Call): Promise<UpdateInfo> => {
    const { disk, git } = opened;
    const first = await now(opened);
    const middle = MIDDLE[first.operation];
    if (middle) {
      throw new Refused(
        'invalid',
        `The repository is in the middle of ${middle}: conclude or abort it before the project is updated.`,
      );
    }
    if (!first.branch) {
      throw new Refused('invalid', 'No branch is checked out: there is nothing to update.');
    }
    await byGit(() => fetch(git.repository));
    const before = await now(opened);
    const { branch, upstream } = before;
    const theirs = before.refs.find(ref => ref.kind === RefKind.REMOTE && ref.name === upstream);
    if (!theirs) {
      await tell(opened, call);
      if (upstream) {
        throw new Refused(NO_UPSTREAM, `${upstream}, which ${branch} follows, is not on the remote any more.`);
      }
      if (!hasRemote(before)) {
        throw new Refused(NO_REMOTE, 'This repository has no remote: there is nothing to update from.');
      }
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
    if (conflicted) {
      throw new Refused('invalid', `${conflicted.path} is in conflict: resolve it before the project is updated.`);
    }
    const commits = await byGit(() => commitsOf(git.repository, branch, upstream));

    const { names, touched, back, told } = await changesAside(opened, account, call, before, 'Update');

    try {
      if (how === 'reset') {
        const lost = await byGit(() => lostByReset(git.repository, before.head, theirs.full));
        if (lost.length) {
          throw new Refused(
            'invalid',
            `A reset would lose ${lost.length === 1 ? 'a file' : 'files'} of the repository that ${lost.length === 1 ? 'is' : 'are'} changed and not committed: ${lost.join(', ')}. Commit or remove ${lost.length === 1 ? 'it' : 'them'} first.`,
          );
        }
      }
      await byGit(() => take(git.repository, how, upstream, theirs.full));
    } catch (error) {
      if (!(error instanceof Refused)) {
        throw error;
      }
      /* what may be another in the files by now is everything between the two branches */
      for (const file of await filesBetween(git.repository, before.head, theirs.full, git.within).catch(() => [])) {
        for (const path of pathsOf(file)) {
          touched.add(path);
        }
      }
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
    const files = await byGit(() => filesBetween(git.repository, before.head, after.head, git.within));
    for (const file of files) {
      for (const path of pathsOf(file)) {
        touched.add(path);
      }
    }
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
  return { hasRemote, upToDate, updateLinked, updateOwn };
}
