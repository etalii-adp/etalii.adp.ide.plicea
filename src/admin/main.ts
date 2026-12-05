/* The administration portal (spec 101). By what the storage says of the program it shows the set-up, the choice of a
   data folder alone, the sign-in of the administrator, or, signed in, that the portal is set up. The administrator's
   name and password are set here, with the start code of the program, before anything of a user is shown. */
import { h, type ComponentChild } from 'preact';
import { $, $$, elementOf } from '../common/dom';
import { pageReady } from '../common/nav';
import { startStored } from '../common/away';
import { startPage } from '../common/page';
import { reason } from '../common/reason';
import { ResetPassword } from '../common/sign-in/forms.tsx';
import { say } from '../common/sign-in/say';
import { connect } from '../storage';
import { FolderForm, Ready, SetUpForm, SignInForm } from './setup.tsx';

const field = (selector: string): HTMLInputElement => $<HTMLInputElement>(selector);
const refuse = (error: unknown): void => say($('#su-msg'), reason(error), 'bad');

async function start(): Promise<void> {
  /* a sign-in that ended, here or in another window, shows the administrator's sign-in on this page: the login page
     is the user portal's, and on a port of its own this portal has none */
  let signedOut = (): void => undefined;
  startPage({ signedOut: () => signedOut() });
  const { admin, identity } = await connect();
  /* the program opened the browser with its start code after the #, which is taken from the address at once */
  const code = /^#code=([\w-]+)$/.exec(location.hash)?.[1] ?? '';
  if (code) history.replaceState(null, '', location.pathname + location.search);

  const step = $('#ad-step');
  /* every step is drawn as new elements, so that what one step listened to is gone with it */
  const show = (what: ComponentChild): void => step.replaceChildren(elementOf(h('div', null, what)));
  const submitted = (form: string, run: () => void): void =>
    $(form).addEventListener('submit', event => {
      event.preventDefault();
      run();
    });

  /* shows what the state of the program asks for */
  let showing = false;
  async function shown(): Promise<void> {
    showing = true;
    try {
      await Promise.all([admin.load(), identity.load()]);
    } finally {
      showing = false;
    }
    if (admin.state === 'set-up') setUp();
    else if (!identity.signedIn) signIn();
    else if (admin.state === 'folder') folder();
    else ready();
  }
  /* told while the state is being read, the reading shows what it found */
  signedOut = () => {
    if (!showing) void shown();
  };

  function setUp(): void {
    show(h(SetUpForm, { offered: admin.offeredFolder }));
    field('#su-code').value = code;
    submitted('#setUpForm', () => {
      say($('#su-msg'), '');
      if (field('#su-pw').value !== field('#su-pw2').value) {
        say($('#su-msg'), 'The two passwords are not the same.', 'bad');
        return;
      }
      admin
        .setUp(
          field('#su-name').value,
          field('#su-pw').value,
          field('#su-code').value,
          field('#su-folder').value,
          field('#su-keep').checked,
        )
        .then(shown, refuse);
    });
    field('#su-name').focus();
  }

  function folder(): void {
    show(h(FolderForm, { offered: admin.offeredFolder, problem: admin.folderProblem }));
    field('#su-code').value = code;
    submitted('#folderForm', () => {
      say($('#su-msg'), '');
      admin.chooseFolder(field('#su-code').value, field('#su-folder').value).then(shown, refuse);
    });
  }

  function signIn(said = ''): void {
    show([h(SignInForm, null), h(ResetPassword, { email: false })]);
    field('#rs-code').value = code;
    const password = field('#lg-pw');
    const refused = $('#lg-err');
    say(refused, said);
    submitted('#loginForm', () => {
      identity
        .signIn('', field('#lg-email').value.trim(), password.value, field('#lg-keep').checked)
        .then(shown, (error: unknown) => {
          say(refused, reason(error), 'bad');
          password.focus();
          password.select();
        });
    });
    submitted('#resetForm', () => {
      identity.resetPassword(field('#rs-email').value.trim(), field('#rs-code').value, field('#rs-pw').value).then(
        () => signIn('Your new password is set. Sign in with it.'),
        (error: unknown) => say($('#rs-msg'), reason(error), 'bad'),
      );
    });
    /* the sign-in and the new password are steps of one panel, as on the login page */
    for (const button of $$<HTMLButtonElement>('[data-step]', step))
      button.addEventListener('click', () => {
        for (const part of $$('.lg-step', step)) part.hidden = part.id !== button.dataset.step;
        $<HTMLElement>(`#${button.dataset.step} input`).focus();
      });
    field('#lg-email').focus();
  }

  function ready(): void {
    /* the user portal asks for the start code where an account is made: it goes along as it came, after the # */
    const portal = admin.userPortal + 'login/' + (code ? `#code=${code}` : '');
    show(h(Ready, { name: identity.user.name, folder: admin.dataFolder, portal }));
    $('#ad-out').addEventListener('click', () => void identity.signOut().then(shown));
  }

  await shown();
  pageReady();
}

startStored(start);
