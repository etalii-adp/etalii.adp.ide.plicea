/* The login page. An email with the password signs in. Single sign-on and a git provider are asked as well, where the
   storage offers them; the identity store says what each of them answers. A workspace on a person's own computer has
   its accounts made here, and a forgotten password set anew, each with the start code of the program. */
import '../given/symbols';
import { ignored } from '../../log';
import { h } from 'preact';
import { $, $$, draw, elementOf, hit } from '../portal/dom';
import { go, pageReady } from '../portal/nav';
import { startStored } from '../portal/dialogs/away';
import { startPage } from '../portal/page';
import { reason } from '../portal/dialogs/reason';
import { visit } from '../../storage';
import { connect } from '../portal/connect';
import { AccountLinks, CreateAccount, Providers, ResetPassword } from '../portal/sign-in/forms.tsx';
import { IN_BROWSER } from '../portal/sign-in/forms';
import { say } from '../portal/sign-in/say';
import { present } from '../../platform/present';

const field = (selector: string): HTMLInputElement => $<HTMLInputElement>(selector);

async function start(): Promise<void> {
  startPage();
  const { identity, projects } = await connect();
  await identity.load();
  /* Where signing in leads: the list of projects, or, on a workspace that was started on a project, that project in
     the IDE. A list that cannot be read leads to the list, which says so. */
  const onward = async (): Promise<void> => {
    /* the online version of Plicea opens the project the person had open last, Atlas the first time, without
       waiting here for the clone: the IDE says how the clone stands, and offers to try again where the repository
       cannot be reached (etalii.adp spec 105, FR-025). What this tab had open is somebody else's where another
       person signed out in it, so the account's own last project decides. */
    if (identity.inBrowser) {
      visit.set('project', '');
      go('ide');
      return;
    }
    if (identity.fixedWorkspace) {
      await projects.load().catch(ignored('client/login/login'));
      if (projects.startedId) {
        visit.set('project', projects.startedId);
        go('ide');
        return;
      }
    }
    go('projects');
  };
  /* as what the form starts with, so a reset of the form brings them back */
  field('#lg-ws').defaultValue = identity.workspace;
  field('#lg-email').defaultValue = identity.user.email;
  const workspace = (): string => field('#lg-ws').value.trim();
  /* only the ways the storage offers show */
  const offered = (way: (typeof identity.ways)[number]): boolean => identity.ways.includes(way);
  $('#loginForm [data-step=ssoForm]').hidden = !offered('single-sign-on');
  $('#loginForm [data-step=gitStep]').hidden = !offered('git-provider');
  $('#loginForm .or').hidden = !offered('single-sign-on') && !offered('git-provider');

  /* the question that is out; an answer to an earlier one, or to a step that was left, is dropped */
  let asked = 0;
  /* asks, and shows the answer unless something else was asked in between */
  function ask(target: HTMLElement, waiting: string, signedIn: Promise<void>, busy: HTMLButtonElement[]): void {
    const mine = ++asked;
    say(target, waiting, 'wait');
    busy.forEach(button => {
      button.disabled = true;
    });
    signedIn
      .then(
        () => {
          if (mine === asked) {
            void onward();
          }
        },
        (error: unknown) => {
          if (mine === asked) {
            say(target, reason(error));
          }
        },
      )
      .finally(() => {
        busy.forEach(button => {
          button.disabled = false;
        });
      });
  }

  /* shows one step of the panel: the sign-in form, single sign-on, or the git providers */
  function show(id: string): void {
    asked++;
    $$('.lg-step').forEach(step => {
      step.hidden = step.id !== id;
    });
    $$('.lg-msg').forEach(msg => {
      say(msg, '');
    });
    field('#lg-pw').classList.remove('bad');
    if (id === 'ssoForm') {
      field('#sso-ws').value = field('#lg-ws').value;
    }
    $<HTMLElement>(`#${id} input, #${id} button`).focus();
  }

  /* email and password */
  const password = field('#lg-pw');
  const refused = $('#lg-err');
  const refuse = (why: string): void => {
    say(refused, why, 'bad');
    password.classList.add('bad');
    password.focus();
    password.select();
  };
  $('#loginForm').addEventListener('submit', event => {
    event.preventDefault();
    if (!password.value) {
      refuse('Enter your password.');
      return;
    }
    identity
      .signIn(workspace(), field('#lg-email').value.trim(), password.value, field('#lg-keep').checked)
      .then(onward, (error: unknown) => {
        refuse(reason(error));
      });
  });
  password.addEventListener('input', () => {
    say(refused, '');
    password.classList.remove('bad');
  });

  /* single sign-on: the workspace is asked for its identity provider */
  $('#ssoForm').addEventListener('submit', event => {
    event.preventDefault();
    const workspace = field('#sso-ws').value.trim();
    const target = $('#sso-msg');
    if (!workspace) {
      say(target, 'Enter the workspace you sign in to.', 'bad');
      return;
    }
    ask(target, `Asking ${workspace} for its identity provider…`, identity.singleSignOn(workspace), [
      $<HTMLButtonElement>('#ssoForm [type=submit]'),
    ]);
  });

  /* a git provider confirms who you are */
  const providers = $('#git-providers');
  draw(
    providers,
    h(Providers, {
      names: identity.providers,
      choose: name => {
        ask(
          $('#git-msg'),
          `Waiting for ${name} to confirm who you are…`,
          identity.providerSignIn(workspace(), name),
          $$<HTMLButtonElement>('button', providers),
        );
      },
    }),
  );

  document.addEventListener('click', event => {
    const to = hit(event, '[data-step]');
    if (to) {
      show(present(to.dataset.step, 'to.dataset.step'));
    }
  });

  /* the workspace is the computer itself: its name stands, and its accounts are made here */
  if (identity.fixedWorkspace) {
    if (identity.signedIn) {
      await onward();
      return;
    }
    field('#lg-ws').readOnly = true;
    /* the online version keeps its accounts in this browser: made without a start code, never reset (etalii.adp spec 105,
       amendment 1) */
    const inBrowser = identity.inBrowser;
    /* the online version's workspaces are chosen on the projects page, never at sign-in (etalii.adp spec 105, FR-039) */
    if (inBrowser) {
      for (const shown of [field('#lg-ws'), $('label[for=lg-ws]')]) {
        shown.hidden = true;
      }
    }
    $('#loginForm').append(elementOf(h(AccountLinks, { resets: !inBrowser })));
    if (inBrowser) {
      $('#loginForm').append(elementOf(h('p', { class: 'lg-hint', id: 'lg-in-browser' }, IN_BROWSER)));
    }
    $('.lg').append(
      elementOf(h(CreateAccount, { first: !identity.accounts, inBrowser })),
      ...(inBrowser ? [] : [elementOf(h(ResetPassword, { email: true }))]),
    );
    if (!inBrowser) {
      /* the program opened the browser with its start code after the #, which is taken from the address at once */
      const code = /^#code=([\w-]+)$/.exec(location.hash)?.[1] ?? '';
      if (code) {
        history.replaceState(null, '', location.pathname + location.search);
      }
      field('#cr-code').defaultValue = field('#rs-code').defaultValue = code;
    }

    $('#createForm').addEventListener('submit', event => {
      event.preventDefault();
      const target = $('#cr-msg');
      if (inBrowser && field('#cr-pw').value !== field('#cr-pw2').value) {
        say(target, 'The two passwords differ.', 'bad');
        return;
      }
      identity
        .createAccount(
          field('#cr-name').value,
          field('#cr-email').value,
          field('#cr-pw').value,
          inBrowser ? '' : field('#cr-code').value,
          field('#cr-keep').checked,
        )
        .then(onward, (error: unknown) => {
          say(target, reason(error), 'bad');
        });
    });
    if (!inBrowser) {
      $('#resetForm').addEventListener('submit', event => {
        event.preventDefault();
        const email = field('#rs-email').value.trim();
        identity.resetPassword(email, field('#rs-code').value, field('#rs-pw').value).then(
          () => {
            field('#rs-pw').value = '';
            show('loginForm');
            field('#lg-email').value = email;
            say(refused, 'Your new password is set. Sign in with it.');
            password.focus();
          },
          (error: unknown) => {
            say($('#rs-msg'), reason(error), 'bad');
          },
        );
      });
    }
    if (!identity.accounts) {
      show('createForm');
    }
  }
  pageReady();
}

startStored(start);
