/* Branches: making, checking out, renaming, deleting, merging, rebasing and comparing them, as the program answers it: a part of the git store (context.ts). */
import { Refused, IN_THE_WAY, plural } from '../../../../ide/ide-hierarchy/0.0.1/service/public';
import { ChangeState, Git, RefKind } from '../../../../../core/storage/gen/adp/storage/v1/git_pb';
import {
  checkout,
  compare,
  createBranch,
  deleteBranch,
  destinationOf,
  giveUp,
  inTheWay,
  notMerged,
  renameBranch,
  checkedOut,
  type RootRead,
  commitsOf,
  filesBetween,
  take,
} from '../../../../ide/ide-git/0.0.1/service/public';
import { MIDDLE, stoppedAt, pathsOf, commitOf, fileOf } from './context';
import type { GitContext } from './steps/steps';
import { accountOf, inTurn, type Account, type Call, type Opened } from './host';
import { textOrder } from '../../../../../core/platform/texts/order';
import { asText } from '../../../../../core/platform/texts/as-text';

/* Has the server answer the calls of git about branches: check out, make, rename, delete and compare them. */
export function serveBranches(context: GitContext): void {
  const { workspace, server, listsOf, tell, project, own, now, seen, byGit, changesAside, notInTheMiddle } = context;
  /* a branch that was checked out is among the person's recent ones */
  const recent = (opened: Opened, account: Account, ...branches: string[]): Promise<void> =>
    listsOf(opened.disk.id).change(account.id, kept => {
      for (const branch of branches) {
        if (branch) {
          checkedOut(kept, branch);
        }
      }
    });
  /* Tells every window what is another after the commit that is checked out became another: the files between the
     two commits, with those somebody names beside them, and what git says now. */
  const movedFrom = async (
    opened: Opened,
    call: Call,
    from: string,
    beside: Iterable<string> = [],
  ): Promise<RootRead> => {
    const { disk, git } = opened;
    const state = await git.settled();
    const touched = new Set(beside);
    if (from && state.head && from !== state.head) {
      for (const file of await filesBetween(git.repository, from, state.head, git.within).catch(() => [])) {
        for (const path of pathsOf(file)) {
          touched.add(path);
        }
      }
    }
    if (touched.size) {
      await workspace.opened.changed(disk.id, touched, call);
    }
    await tell(opened, call);
    return state;
  };
  server.on(Git.method.createBranch, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    await own(opened, request.root);
    const name = request.name.trim();
    if (!name) {
      throw new Refused('invalid', 'A branch needs a name.');
    }
    return inTurn(opened, async () => {
      const { git } = opened;
      const before = await now(opened);
      if (request.checkout) {
        notInTheMiddle(before, 'another branch is checked out');
      }
      const refusal = await byGit(() => createBranch(git.repository, name, request.at.trim(), request.checkout)).then(
        () => null,
        (error: unknown) => error,
      );
      /* a branch that was made and could not be checked out is there all the same */
      const after = await git.settled();
      if (request.checkout && after.branch === name) {
        await recent(opened, account, before.branch, name);
      }
      await movedFrom(opened, call, before.head);
      if (refusal) {
        throw refusal instanceof Error ? refusal : new Error(asText(refusal));
      }
      return { message: `Branch ${name} was created` };
    });
  });
  /* Checks out a branch, or a tag or a commit with no branch. Changes that are not committed stay where the checkout
     writes over none of them. Where it would, it is refused with their names, until it is asked for as "Smart
     Checkout", which sets the changes of the project aside on the shelf and puts them back, or as "Force Checkout",
     which gives the changes up as git's forced checkout does. */
  server.on(Git.method.checkout, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    await own(opened, request.root);
    const asked = request.ref.trim();
    if (!asked) {
      throw new Refused('invalid', 'Say which branch, tag or commit to check out.');
    }
    return inTurn(opened, async () => {
      const { git } = opened;
      const before = await now(opened);
      notInTheMiddle(before, 'another branch is checked out');
      const to = destinationOf(before, asked);
      if (to.branch && to.branch === before.branch) {
        return { message: `${to.label} is checked out already` };
      }
      const way = await byGit(() => inTheWay(git.repository, before, to.at, git.within));
      if (way.length && !request.smart && !request.force) {
        throw new Refused(
          IN_THE_WAY,
          `Your local changes to the following ${way.length === 1 ? 'file' : 'files'} would be overwritten by checkout:\n${way
            .map(change => change.path)
            .sort(textOrder)
            .join('\n')}`,
        );
      }
      let back = (): Promise<string> => Promise.resolve('');
      let touched = new Set<string>();
      if (way.length && request.smart) {
        ({ back, touched } = await changesAside(opened, account, call, before, 'Checkout'));
      } else if (way.length) {
        /* as a forced checkout of git: every change to a file git tracks, and the files it does not track that are in
           the way */
        const given = [
          ...before.changed.filter(change => change.state !== ChangeState.UNVERSIONED),
          ...way.filter(change => change.state === ChangeState.UNVERSIONED),
        ];
        await byGit(() => giveUp(git.repository, git.within, given));
        for (const change of given) {
          for (const path of pathsOf(change)) {
            touched.add(path);
          }
        }
      }
      try {
        await byGit(() => checkout(git.repository, to));
      } catch (error) {
        /* git refused: the changes that were set aside are back, and its own words say why */
        await back();
        await movedFrom(opened, call, before.head, touched);
        throw error;
      }
      const cameBackAs = await back();
      const after = await git.settled();
      await recent(opened, account, before.branch, after.branch);
      await movedFrom(opened, call, before.head, touched);
      return { message: `Checked out ${to.label}${cameBackAs}` };
    });
  });
  server.on(Git.method.renameBranch, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    await own(opened, request.root);
    const [name, to] = [request.name.trim(), request.to.trim()];
    if (!to) {
      throw new Refused('invalid', 'A branch needs a name.');
    }
    return inTurn(opened, async () => {
      await now(opened);
      await byGit(() => renameBranch(opened.git.repository, name, to));
      await listsOf(opened.disk.id).change(account.id, kept => {
        kept.branches = kept.branches.map(branch => (branch === name ? to : branch));
      });
      await opened.git.settled();
      await tell(opened, call);
      return { message: `Renamed ${name} to ${to}` };
    });
  });
  /* Deletes a branch, and says how many of its commits were not merged and the commit it was at: the page offers to
     restore it there, as a JetBrains IDE does. The branch that is checked out is not deleted. */
  server.on(Git.method.deleteBranch, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    const name = request.name.trim();
    return inTurn(opened, async () => {
      const { git } = opened;
      const before = await now(opened);
      if (name === before.branch) {
        throw new Refused('invalid', `${name} is checked out: check out another branch before it is deleted.`);
      }
      const branch = before.refs.find(ref => ref.kind === RefKind.LOCAL && ref.name === name);
      if (!branch) {
        throw new Refused('unknown', `There is no branch ${name} here.`);
      }
      const lost = await byGit(() => notMerged(git.repository, before, name));
      await byGit(() => deleteBranch(git.repository, name, request.unmerged));
      await git.settled();
      await tell(opened, call);
      return {
        message:
          `Deleted branch ${name}` +
          (lost ? `, with ${plural(lost, 'commit')} that ${lost === 1 ? 'was' : 'were'} not merged` : ''),
        hash: branch.full,
      };
    });
  });
  /* Merges a branch into the one that is checked out, or rebases that one on it, with the changes of the project that
     are not committed set aside and put back as an update does. */
  const integrate =
    (how: 'merge' | 'rebase') =>
    async (request: { projectId: string; root: string; ref: string }, call: Call): Promise<{ message: string }> => {
      const account = accountOf(workspace, call);
      const opened = await project(request, call);
      await own(opened, request.root);
      const other = request.ref.trim();
      return inTurn(opened, async () => {
        const { git } = opened;
        const before = await now(opened);
        notInTheMiddle(before, how === 'merge' ? 'a branch is merged' : 'the branch is rebased');
        const { branch } = before;
        if (!branch) {
          throw new Refused(
            'invalid',
            `No branch is checked out: there is nothing to ${how === 'merge' ? 'merge into' : 'rebase'}.`,
          );
        }
        const theirs = before.refs.find(ref => ref.name === other);
        if (!theirs) {
          throw new Refused('unknown', `There is no branch or tag ${other} here.`);
        }
        if (other === branch) {
          throw new Refused('invalid', `${branch} is the branch that is checked out.`);
        }
        const coming = await byGit(() => commitsOf(git.repository, branch, other));
        if (!coming.length) {
          return { message: how === 'merge' ? 'Already up to date' : `${branch} is up to date with ${other}` };
        }
        const conflicted = before.changed.find(change => change.state === ChangeState.CONFLICTED);
        if (conflicted) {
          throw new Refused('invalid', `${conflicted.path} is in conflict: resolve it first.`);
        }
        const { names, touched, back, told } = await changesAside(
          opened,
          account,
          call,
          before,
          how === 'merge' ? 'Merge' : 'Rebase',
        );
        try {
          await byGit(() => take(git.repository, how, other, theirs.full));
        } catch (error) {
          if (!(error instanceof Refused)) {
            throw error;
          }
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
          return { message: stoppedAt(how, branch, other, state, names) };
        }
        const after = await git.settled();
        for (const file of await filesBetween(git.repository, before.head, after.head, git.within).catch(() => [])) {
          for (const path of pathsOf(file)) {
            touched.add(path);
          }
        }
        const cameBackAs = await back();
        await told();
        return {
          message: (how === 'merge' ? `Merged ${other} into ${branch}` : `Rebased ${branch} on ${other}`) + cameBackAs,
        };
      });
    };
  server.on(Git.method.merge, integrate('merge'));
  server.on(Git.method.rebase, integrate('rebase'));
  /* a branch, a tag or a commit beside what is checked out: the commits each has that the other has not, and the
     files of the project that are another there */
  server.on(Git.method.compare, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    const { disk, git } = opened;
    const state = await seen(opened);
    const found = await byGit(() => compare(git.repository, state, request.ref.trim(), git.within));
    await disk.levelsRead();
    return {
      theirs: found.theirs.map(commit => commitOf(commit)),
      ours: found.ours.map(commit => commitOf(commit)),
      files: found.files.map(file => fileOf(disk, file)),
    };
  });
}
