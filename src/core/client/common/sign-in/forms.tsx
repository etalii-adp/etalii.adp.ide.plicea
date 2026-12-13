/* The forms of signing in that the login page and the administration portal share (spec 101): the git providers that
   can confirm who you are, and what a program on a person's own computer adds: making an account, and setting a new
   password, each with the start code. */
import type { VNode } from 'preact';
import { ico } from '../../../../tools/ide/ide-symbols/client/icon.tsx';

/* choose gets the provider that was clicked */
export const Providers = ({ names, choose }: { names: readonly string[]; choose: (name: string) => void }): VNode => (
  <>
    {names.map(name => (
      <button class="btn" type="button" data-provider={name} onClick={() => choose(name)}>
        {ico('branch', 'c-muted')}
        {name}
      </button>
    ))}
  </>
);

/* where the start code is, said under the field that asks for it */
export const CodeField = ({ id }: { id: string }): VNode => (
  <>
    <label for={id}>Start code</label>
    <input class="in mono" id={id} autocomplete="off" placeholder="XXXX-XXXX" aria-describedby={id + '-hint'} />
    <p class="lg-hint" id={id + '-hint'}>
      The start code is in the output of the program you started on this computer.
    </p>
  </>
);

/* under the sign-in form: the ways to an account, and to a password that is known again */
/* resets is false in the online version, whose accounts are kept in the browser and whose passwords are not reset (etalii.adp
   spec 105, FR-037) */
export const AccountLinks = ({ resets = true }: { resets?: boolean }): VNode => (
  <div class="lg-more">
    <button class="btn" type="button" data-step="createForm">
      Create your account
    </button>
    {resets ? (
      <button class="btn" type="button" data-step="resetForm">
        Forgot your password?
      </button>
    ) : null}
  </div>
);

/* what the online version's sign-in page says of its accounts (FR-037) */
export const IN_BROWSER =
  'Accounts of the online version are kept in this browser only: nothing of them leaves it, and a forgotten password cannot be reset.';

/* first is true while the computer has no account: there is no sign-in to go back to then. inBrowser is the online version's:
   no start code, the password twice, and where the account is kept (FR-032, FR-037) */
export const CreateAccount = ({ first, inBrowser = false }: { first: boolean; inBrowser?: boolean }): VNode => (
  <form class="lg-step" id="createForm" novalidate hidden>
    <h2>Create your account</h2>
    {inBrowser ? (
      <p class="lg-hint">{IN_BROWSER}</p>
    ) : first ? (
      <p class="lg-hint">This computer has no account yet. Your account is kept on this computer.</p>
    ) : (
      ''
    )}
    <label for="cr-name">Name</label>
    <input class="in" id="cr-name" autocomplete="name" />
    <label for="cr-email">Email</label>
    <input class="in" id="cr-email" type="email" autocomplete="email" />
    <label for="cr-pw">Password</label>
    <input class="in" id="cr-pw" type="password" autocomplete="new-password" />
    {inBrowser ? (
      <>
        <label for="cr-pw2">Password again</label>
        <input class="in" id="cr-pw2" type="password" autocomplete="new-password" />
      </>
    ) : (
      <CodeField id="cr-code" />
    )}
    <p class="lg-msg" id="cr-msg" role="alert" hidden></p>
    <label class="ckl" for="cr-keep">
      <input type="checkbox" id="cr-keep" checked /> Keep me signed in {inBrowser ? 'here' : 'on this computer'}
    </label>
    <button class="btn pri" type="submit">
      Create Account
    </button>
    {first ? (
      ''
    ) : (
      <button class="btn" type="button" data-step="loginForm">
        Back to Sign In
      </button>
    )}
  </form>
);

/* email is false where the account signs in with a name, as the administrator does */
export const ResetPassword = ({ email }: { email: boolean }): VNode => (
  <form class="lg-step" id="resetForm" novalidate hidden>
    <h2>Set a new password</h2>
    <label for="rs-email">{email ? 'Email' : 'Administrator name'}</label>
    {email ? (
      <input class="in" id="rs-email" type="email" autocomplete="email" />
    ) : (
      <input class="in" id="rs-email" autocomplete="username" />
    )}
    <CodeField id="rs-code" />
    <label for="rs-pw">New password</label>
    <input class="in" id="rs-pw" type="password" autocomplete="new-password" />
    <p class="lg-msg" id="rs-msg" role="alert" hidden></p>
    <button class="btn pri" type="submit">
      Set Password
    </button>
    <button class="btn" type="button" data-step="loginForm">
      Back to Sign In
    </button>
  </form>
);
