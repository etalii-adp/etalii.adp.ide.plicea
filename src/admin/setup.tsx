/* What the administration portal draws before it shows anything of a user (spec 101): the set-up, the choice of a data
   folder alone, the sign-in, a new password, and what it says once it is set up. */
import type { VNode } from 'preact';
import { CodeField } from '../common/sign-in/forms.tsx';

/* the folder in which the data of all users is kept, with the one that is offered filled in */
const FolderField = ({ offered }: { offered: string }): VNode => (
  <>
    <label for="su-folder">Data folder</label>
    <input class="in mono" id="su-folder" autocomplete="off" value={offered} aria-describedby="su-folder-hint" />
    <p class="lg-hint" id="su-folder-hint">
      The folder on this computer in which the data of all users is kept: their settings, their workspaces and the
      repositories in them. A folder that is not there yet is made.
    </p>
  </>
);

export const SetUpForm = ({ offered }: { offered: string }): VNode => (
  <form class="lg-step" id="setUpForm" novalidate>
    <h2>Set up this portal</h2>
    <p class="lg-hint">
      This portal has no administrator yet. The user portal opens once you have set a name and a password for the
      administrator and chosen the data folder.
    </p>
    <label for="su-name">Administrator name</label>
    <input class="in" id="su-name" autocomplete="username" />
    <label for="su-pw">Password</label>
    <input class="in" id="su-pw" type="password" autocomplete="new-password" />
    <label for="su-pw2">Password, once more</label>
    <input class="in" id="su-pw2" type="password" autocomplete="new-password" />
    <CodeField id="su-code" />
    <FolderField offered={offered} />
    <p class="lg-msg" id="su-msg" role="alert" hidden></p>
    <label class="ckl" for="su-keep">
      <input type="checkbox" id="su-keep" checked /> Keep me signed in on this computer
    </label>
    <button class="btn pri" type="submit">
      Set Up
    </button>
  </form>
);

/* the data folder that was chosen cannot be used: why, and another one */
export const FolderForm = ({ offered, problem }: { offered: string; problem: string }): VNode => (
  <form class="lg-step" id="folderForm" novalidate>
    <h2>Choose the data folder</h2>
    <p class="lg-hint">{problem} The user portal stays closed until a data folder can be used.</p>
    <CodeField id="su-code" />
    <FolderField offered={offered} />
    <p class="lg-msg" id="su-msg" role="alert" hidden></p>
    <button class="btn pri" type="submit">
      Use This Folder
    </button>
  </form>
);

export const SignInForm = (): VNode => (
  <form class="lg-step" id="loginForm" novalidate>
    <h2>Sign in as the administrator</h2>
    <label for="lg-email">Administrator name</label>
    <input class="in" id="lg-email" autocomplete="username" />
    <label for="lg-pw">Password</label>
    <input class="in" id="lg-pw" type="password" autocomplete="current-password" aria-describedby="lg-err" />
    <p class="lg-msg" id="lg-err" role="alert" hidden></p>
    <label class="ckl" for="lg-keep">
      <input type="checkbox" id="lg-keep" checked /> Keep me signed in on this computer
    </label>
    <button class="btn pri" type="submit">
      Sign In
    </button>
    <div class="lg-more">
      <button class="btn" type="button" data-step="resetForm">
        Forgot your password?
      </button>
    </div>
  </form>
);

/* signed in, and set up: where the data is, and that the user portal is open */
export const Ready = ({ name, folder, portal }: { name: string; folder: string; portal: string }): VNode => (
  <div class="lg-step" id="readyStep">
    <h2>This portal is set up</h2>
    <dl class="ad-facts">
      <dt>Administrator</dt>
      <dd id="ad-name">{name}</dd>
      <dt>Data folder</dt>
      <dd class="mono" id="ad-folder">
        {folder}
      </dd>
      <dt>User portal</dt>
      <dd>
        <a id="ad-portal" href={portal}>
          Open the user portal
        </a>
        , where everybody makes an account and signs in
      </dd>
    </dl>
    <button class="btn" type="button" id="ad-out">
      Sign Out
    </button>
  </div>
);
