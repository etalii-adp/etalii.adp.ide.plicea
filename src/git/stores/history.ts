/* From a commit: cherry-pick, revert and reset, as the program answers it: a part of the git store (context.ts). */
import { Refused } from '../../storage/backend';
import type { Call } from '../../service/common/core';
import { ChangeState, Git } from '../../storage/gen/adp/storage/v1/git_pb';
import { cherryPick, modeOf, reset, revert } from '../program/log';
import { filesBetween, lostByReset } from '../program/update';
import { inTurn } from '../../service/workspace/stores/history';
import { accountOf } from '../../service/workspace/stores/shared';
import { MIDDLE, stoppedIn, pathsOf } from './context';
import type { GitContext } from './steps';

export function serveHistory(context: GitContext): void {
  const { workspace, server, tell, project, own, now, byGit, changesAside, notInTheMiddle, commitAt } = context;
  /* Applies the change of a commit on top of what is checked out, or takes it back, as a commit of its own. The
     changes of the project that are not committed are set aside and put back as an update does; where it stops at a
     conflict they stay on the shelf until it is concluded, and where git refuses everything is as it was. */
  const applying =
    (how: 'cherry-pick' | 'revert') =>
    async (request: { projectId: string; root: string; hash: string }, call: Call): Promise<{ message: string }> => {
      const account = accountOf(workspace, call);
      const opened = await project(request, call);
      await own(opened, request.root);
      return inTurn(opened, async () => {
        const { git } = opened;
        const before = await now(opened);
        notInTheMiddle(before, how === 'cherry-pick' ? 'a commit is cherry-picked' : 'a commit is reverted');
        const conflicted = before.changed.find(change => change.state === ChangeState.CONFLICTED);
        if (conflicted) throw new Refused('invalid', `${conflicted.path} is in conflict: resolve it first.`);
        const { commit, files, branches } = await commitAt(opened, request.hash);
        const subject = commit.message.split('\n', 1)[0];
        /* a commit the branch that is checked out has already applies nothing, and one it has not takes nothing back:
           said before git is asked, which would stop in the middle of an empty commit */
        if (before.branch) {
          const behind = branches.includes(before.branch);
          if (how === 'cherry-pick' && behind)
            throw new Refused(
              'invalid',
              `${commit.short} is behind what is checked out already: there is nothing to apply.`,
            );
          if (how === 'revert' && !behind)
            throw new Refused(
              'invalid',
              `${commit.short} is not behind what is checked out: there is nothing to take back.`,
            );
        }
        const { names, touched, back, told } = await changesAside(
          opened,
          account,
          call,
          before,
          how === 'cherry-pick' ? 'Cherry-Pick' : 'Revert',
        );
        for (const file of files) for (const path of pathsOf(file)) touched.add(path);
        try {
          await byGit(() => (how === 'cherry-pick' ? cherryPick : revert)(git.repository, commit.hash));
        } catch (error) {
          if (!(error instanceof Refused)) throw error;
          const state = await git.settled();
          if (!MIDDLE[state.operation]) {
            /* git refused: everything is as it was, and its own words say why */
            await back();
            await told();
            throw error;
          }
          await told();
          return { message: stoppedIn(how, commit.short, state, names, error.message) };
        }
        const cameBackAs = await back();
        await told();
        return {
          message:
            `${how === 'cherry-pick' ? 'Cherry-pick' : 'Revert'} successful: ${commit.short} ${subject}` + cameBackAs,
        };
      });
    };
  server.on(Git.method.cherryPick, applying('cherry-pick'));
  server.on(Git.method.revert, applying('revert'));
  /* "Reset Current Branch to Here": soft leaves the files and what is to be committed, mixed leaves the files, and
     hard leaves neither, which the page says before it asks for it. A hard reset gives up the changes of the project,
     and is refused where it would lose a change of the repository outside the project's root folder. */
  server.on(Git.method.reset, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    const mode = modeOf(request.mode);
    if (!mode) throw new Refused('invalid', 'Choose how the branch is reset: soft, mixed or hard.');
    return inTurn(opened, async () => {
      const { disk, git } = opened;
      const before = await now(opened);
      notInTheMiddle(before, 'the branch is reset');
      const { branch } = before;
      if (!branch) throw new Refused('invalid', 'No branch is checked out: there is nothing to reset.');
      const { commit } = await commitAt(opened, request.hash);
      const touched = new Set<string>();
      if (mode === 'hard') {
        const inside = git.root ? git.root + '/' : '';
        const lost = (await byGit(() => lostByReset(git.repository, before.head, commit.hash))).filter(
          path => !path.startsWith(inside),
        );
        if (lost.length)
          throw new Refused(
            'invalid',
            `A hard reset would lose ${lost.length === 1 ? 'a file' : 'files'} outside this project that ${lost.length === 1 ? 'is' : 'are'} changed and not committed: ${lost.join(', ')}. Commit or remove ${lost.length === 1 ? 'it' : 'them'} first.`,
          );
        for (const change of before.changed) for (const path of pathsOf(change)) touched.add(path);
        for (const file of await byGit(() => filesBetween(git.repository, before.head, commit.hash, git.root)))
          for (const path of pathsOf(file)) touched.add(path);
      }
      await byGit(() => reset(git.repository, commit.hash, mode));
      await workspace.opened.changed(disk.id, touched, call);
      await git.settled();
      await tell(opened, call);
      return { message: `Reset ${branch} to ${commit.short}` };
    });
  });
}
