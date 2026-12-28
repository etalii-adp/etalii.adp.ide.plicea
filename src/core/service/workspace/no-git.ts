/* Where no tool of the sets serves the Git service, as where the git-storage tool's folder was removed, the program
   still answers it (etalii.adp spec 113, research R6, FR-024): a project's state says that git is not part of this
   program, which the page shows as it shows a git that is not installed, and every other call of it is refused with
   the same words. So the page draws as it does without git, and nothing waits for an answer that never comes. */
import type { DescMessage, DescMethodUnary } from '@bufbuild/protobuf';
import { Refused } from '../../storage/backend';
import { Git } from '../../storage/gen/adp/storage/v1/git_pb';
import { listsOf } from '../../git/program/changes/changelists';
import type { Server } from '../calls/core';

export const NO_GIT = 'Git is not part of this program: its projects are kept, but not as repositories.';

/* Has a server answer every call of git by saying that git is not there. */
export function serveNoGit(server: Server): void {
  if (server.answers(Git.method.read)) {
    return;
  }
  server.on(Git.method.read, () => ({ changelists: listsOf(null).changelists, gitMissing: NO_GIT }), true);
  for (const method of Object.values(Git.method) as Array<DescMethodUnary<DescMessage, DescMessage>>) {
    if (!server.answers(method)) {
      server.on(method, () => {
        throw new Refused('disabled', NO_GIT);
      });
    }
  }
}
