/* The Git page of the Settings of the administration portal, as IntelliJ's Settings, Version Control, Git: the path
   of the git the program runs, "Test", what runs now or why none can, and "Download and Install" where git is missing
   and the program can install it. It is handed what it shows and what its buttons ask for (git.ts). */
import type { VNode } from 'preact';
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

export const GitSettings = ({ git, said, busy, test, install }: GitShown): VNode => (
  <div class="set-section" id="set-git">
    <label for={GIT_PATH}>Path to Git executable</label>
    <div class="set-pair">
      <input
        class="in mono"
        id={GIT_PATH}
        defaultValue={git?.path ?? ''}
        placeholder={git?.found && !git.path ? `${git.found} (found)` : 'Found on the PATH'}
        autocomplete="off"
        spellcheck={false}
        disabled={git?.found === IN_PAGE}
      />
      <button class="btn" type="button" id="set-git-test" disabled={busy} onClick={test}>
        Test
      </button>
    </div>
    <p class="set-about" id="set-git-now">
      {!git
        ? 'Looking for git…'
        : git.found === IN_PAGE
          ? git.installHint
          : git.problem
            ? `Git cannot be run: ${git.problem}`
            : `Runs ${saying(git)}`}
    </p>
    {said ? (
      <p class="set-about" id="set-git-said">
        {said}
      </p>
    ) : (
      ''
    )}
    {git?.problem && git.installer ? (
      <button class="btn pri" type="button" id="set-git-install" disabled={busy} onClick={install}>
        Download and Install
      </button>
    ) : (
      ''
    )}
    {git?.problem && !git.installer && git.installHint ? (
      <p class="set-about" id="set-git-hint">
        {git.installHint}
      </p>
    ) : (
      ''
    )}
  </div>
);
