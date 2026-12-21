/* A notice where the computer of the program has no git it can run, or its git will not do, as IntelliJ's "Git is not
   installed" notification: the git views stay empty until then. The user portal says who sets it right, the
   administrator; the administration portal says it with what sets it right (portal.ts, gitMissing). It shows once for
   each reason, and goes once git can be run. */
import { closeNotice, gitMissing, notice, project } from './reach';

/* the administration portal closes it by the same name once it installed git (admin/git.ts) */
export const GIT_NOTICE = 'git-missing';
let told = '';

/* the notice of the user portal */
function tellUser(why: string): void {
  notice(
    GIT_NOTICE,
    'Git cannot be run',
    `${why}\nThe commit, log and branch views stay empty until the administrator of this program installs git, or sets its path, in the administration portal: Settings, Git.`,
  );
}

/* shows the notice where git cannot be run and it was not told why yet, and takes it away once it can */
export function noticeGit(): void {
  const why = project.git.gitMissing;
  if (why === told) {
    return;
  }
  told = why;
  if (!why) {
    closeNotice(GIT_NOTICE);
  } else {
    (gitMissing() ?? tellUser)(why);
  }
}
