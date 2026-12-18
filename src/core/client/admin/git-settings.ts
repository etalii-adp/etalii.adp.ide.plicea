/* What the template git-settings.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { GitInfo } from '../../storage';

export const GIT_PATH = 'set-git-path';

/* what the online version answers for its git (server/admin.ts): nothing is run there, so nothing is set */
export const IN_PAGE = 'The git in this page';

/* what is said of a git that was looked at */
export const saying = (git: GitInfo): string =>
  git.problem ? git.problem : `${git.version || 'git'}${git.found ? `, at ${git.found}` : ''}`;

export interface GitShown {
  git: GitInfo | undefined;
  said: string;
  busy: boolean;
  test: () => void;
  install: () => void;
}
