/* Git, as the program answers it (FR-027 to FR-037; contracts/storage-contract.md, "Git"): the state of the repository
   the project's root folder is in, read from git itself, the changelists and the recent messages of who asks, and
   committing and rolling back the files that are named. What a terminal's git did shows by itself: git's own folder
   is watched. A file is named by the element it is of and its path there, as the page lists it; here it is a path of
   the project's root folder, and nothing outside that folder can be named. */
import { gitContext } from './context/git-context';
import { gitSteps } from './steps/steps';
import { serveRead } from './read';
import { serveFile } from './file';
import { serveChangelists } from './changes/changelists';
import { serveCommit } from './changes/commit';
import { serveShelf } from './shelf';
import { serveUpdate } from './update';
import { servePush } from './push';
import { serveBranches } from './branches';
import { serveHistory } from './history';
import { serveConflicts } from './changes/conflicts';
import { serveIgnore } from './changes/ignore';
import { serveRemotes } from './remotes';
import type { Workspace } from './host';

export { BY_GIT, NO_REMOTE, NO_UPSTREAM } from './context';

/* Has the workspace's server answer every call of git, part by part. */
export function serveGit(workspace: Workspace): void {
  const base = gitContext(workspace);
  const context = { ...base, ...gitSteps(base) };
  serveRead(context);
  serveFile(context);
  serveChangelists(context);
  serveCommit(context);
  serveShelf(context);
  serveUpdate(context);
  servePush(context);
  serveBranches(context);
  serveHistory(context);
  serveConflicts(context);
  serveIgnore(context);
  serveRemotes(context);
}
