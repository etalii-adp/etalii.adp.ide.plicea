/* Signing in, in a browser on the program as a person starts it (user story 10, SC-014 to SC-016):
   node test/e2e/sign-in.mjs [name]. The first account of a computer, a wrong email and a wrong password, a page opened
   by its address, "Keep me signed in", signing out in two windows, and a forgotten password. Every password is made
   for this run and typed only into the program on this computer. */
import '../git-settings.mjs';
import { chromium } from 'playwright';
import {
  assert,
  createAccount,
  equal,
  newPage,
  newPassword,
  onPage,
  open,
  projectNames,
  ready,
  runner,
  signIn,
  startProgram,
  tokenOf,
} from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);
const WRONG = 'The email or the password is not right.';
const dana = { name: 'Dana Lee', email: 'dana@example.test', password: newPassword() };
const lee = { name: 'Lee Park', email: 'lee@example.test', password: newPassword() };
const shown = (page, selector) => page.locator(selector).isVisible();
/* a page on the sign-in form, as a browser that knows nothing of the program arrives */
const arrive = async (context, errors, program, path = 'login/') => {
  const page = await newPage(context, errors);
  await open(page, program, path);
  await onPage(page, 'login');
  return page;
};

let program = await startProgram();

await test('the first start: the browser opens on making the first account, with the start code from the address', async ({
  another,
  errors,
}) => {
  const page = await newPage(await another(), errors);
  /* the address the program opens the browser on */
  await page.goto(`${program.url}login/#code=${program.startCode}`);
  await onPage(page, 'login');
  assert(await shown(page, '#createForm'), 'The first start does not ask for the first account.');
  assert(!(await shown(page, '#loginForm')), 'The sign-in form shows where there is no account to sign in to.');
  equal(await page.inputValue('#cr-code'), program.startCode, 'the start code in its field');
  assert(!page.url().includes(program.startCode), 'The start code stays in the address.');
  assert(
    !(await page.locator('#createForm [data-step=loginForm]').count()),
    'There is a way back to a sign-in nobody can pass.',
  );

  /* without the code no account is made, and the page says where the code is */
  await createAccount(page, { ...dana, code: 'AAAA-AAAA' });
  await page.waitForSelector('#cr-msg:not([hidden])');
  assert(
    /start code is not right/.test(await page.textContent('#cr-msg')),
    'A wrong start code is not said to be wrong.',
  );
  await createAccount(page, { ...dana, password: '', code: program.startCode });
  await page.waitForFunction(() => /password/i.test(document.querySelector('#cr-msg')?.textContent ?? ''));

  await createAccount(page, { ...dana, code: program.startCode });
  await onPage(page, 'projects');
  assert((await page.textContent('#pj-me')).includes(dana.name), 'The project overview does not say who is signed in.');
  equal(await projectNames(page), [], 'the projects of a new account');

  /* signing out leaves the sign-in form of a computer that has an account, with the one way this computer offers */
  await page.click('#pj-me');
  await onPage(page, 'login');
  assert(await shown(page, '#loginForm'), 'After signing out the sign-in form does not show.');
  for (const way of ['[data-step=ssoForm]', '[data-step=gitStep]', '.or'])
    assert(!(await shown(page, '#loginForm ' + way)), `${way} is offered on a person's own computer.`);
  assert(await page.locator('#lg-ws').evaluate(field => field.readOnly), 'The workspace can be typed over.');
  assert(await shown(page, '[data-step=createForm]'), '"Create your account" is not offered.');
  assert(await shown(page, '[data-step=resetForm]'), '"Forgot your password?" is not offered.');
  equal(await tokenOf(page), { tab: null, browser: null }, 'what the browser keeps of the sign-in after signing out');
});

await test('a wrong email and a wrong password are answered with one message, and more slowly each time', async ({
  another,
  errors,
}) => {
  const page = await arrive(await another(), errors, program);
  const refusedWith = async given => {
    await page.fill('#lg-pw', '');
    const started = Date.now();
    await signIn(page, given);
    await page.waitForSelector('#lg-err.bad:not([hidden])');
    return { text: await page.textContent('#lg-err'), ms: Date.now() - started };
  };
  const nobody = await refusedWith({ email: 'nobody@example.test', password: dana.password });
  const first = await refusedWith({ email: dana.email, password: newPassword() });
  equal(nobody.text, WRONG, 'what a wrong email is answered');
  equal(first.text, WRONG, 'what a wrong password is answered');
  assert(page.url().includes('/login/'), 'A wrong password left the sign-in page.');
  /* the second and third wrong try of one email wait half a second and a second first */
  const second = await refusedWith({ email: dana.email, password: newPassword() });
  const third = await refusedWith({ email: dana.email, password: newPassword() });
  assert(second.ms >= 450, `The second wrong try was answered after ${second.ms} ms.`);
  assert(third.ms >= 950, `The third wrong try was answered after ${third.ms} ms.`);
  equal(third.text, WRONG, 'what the third wrong try is answered');
  /* nothing is locked: the right password signs in, after the wait */
  await signIn(page, dana);
  await onPage(page, 'projects');
});

await test('a page opened by its address shows the sign-in page, and nothing of a project, until somebody signs in', async ({
  another,
  errors,
}) => {
  const context = await another();
  for (const path of ['projects/', 'ide/', 'wizard/', '']) {
    const page = await newPage(context, errors);
    await open(page, program, path);
    if (path) {
      await onPage(page, 'login');
      assert(await shown(page, '#loginForm'), `${path} does not end on the sign-in form.`);
    } else await ready(page);
    assert(!(await page.locator('.pj-row').count()), `${path || 'the start page'} shows a project to nobody.`);
    await page.close();
  }
});

await test('a sign-in lasts for the tab, and with "Keep me signed in on this computer" for the browser', async ({
  another,
  errors,
}) => {
  /* without it: this tab is signed in, and another tab of the same browser is not */
  const context = await another();
  const page = await arrive(context, errors, program);
  await signIn(page, dana);
  await onPage(page, 'projects');
  const held = await tokenOf(page);
  assert(held.tab && !held.browser, 'A sign-in that is not kept is kept by the browser.');
  await page.reload();
  await onPage(page, 'projects');
  const tab = await newPage(context, errors);
  await open(tab, program, 'projects/');
  await onPage(tab, 'login');

  /* with it: every tab of the browser is signed in, also one that is opened later */
  const kept = await another();
  const first = await arrive(kept, errors, program);
  await signIn(first, { ...dana, keep: true });
  await onPage(first, 'projects');
  const keptToken = await tokenOf(first);
  assert(keptToken.browser && !keptToken.tab, 'A sign-in that is kept is not kept by the browser.');
  const second = await newPage(kept, errors);
  await open(second, program, 'projects/');
  await onPage(second, 'projects');
  assert((await second.textContent('#pj-me')).includes(dana.name), 'The second tab does not say who is signed in.');
  /* the sign-in page has nothing to ask of somebody who is signed in */
  await open(second, program, 'login/');
  await onPage(second, 'projects');
});

await test('signing out ends the sign-in in every window at once, and the program forgets it', async ({
  another,
  errors,
}) => {
  const one = await another();
  const first = await arrive(one, errors, program);
  await signIn(first, { ...dana, keep: true });
  await onPage(first, 'projects');
  const second = await newPage(one, errors);
  await open(second, program, 'projects/');
  await onPage(second, 'projects');
  /* another browser with the same account, and somebody else in a third */
  const other = await arrive(await another(), errors, program);
  await signIn(other, dana);
  await onPage(other, 'projects');
  const else_ = await arrive(await another(), errors, program);
  await createAccount(else_, { ...lee, code: program.startCode });
  await onPage(else_, 'projects');

  const { browser: token } = await tokenOf(first);
  await first.click('#pj-me');
  await onPage(first, 'login');
  /* nobody touched the other windows */
  await onPage(second, 'login');
  await onPage(other, 'login');
  equal(await tokenOf(second), { tab: null, browser: null }, 'what the browser keeps after signing out');
  /* the token that was kept is good for nothing: a browser that still has it is not signed in */
  await second.evaluate(kept => localStorage.setItem('plicea-session', kept), token);
  await open(second, program, 'projects/');
  await onPage(second, 'login');
  /* and another person stays signed in */
  await else_.reload();
  await onPage(else_, 'projects');
  assert((await else_.textContent('#pj-me')).includes(lee.name), 'Signing out signed somebody else out.');
});

await test('a sign-in that is kept is there after the program was stopped and started, and one that is not is gone', async ({
  another,
  errors,
}) => {
  const kept = await arrive(await another(), errors, program);
  await signIn(kept, { ...dana, keep: true });
  await onPage(kept, 'projects');
  const passing = await arrive(await another(), errors, program);
  await signIn(passing, lee);
  await onPage(passing, 'projects');
  const { home, port } = program;
  await program.stop();
  program = await startProgram({ home, args: ['--port', String(port)] });
  await reloadAfterRestart(kept);
  await onPage(kept, 'projects');
  assert((await kept.textContent('#pj-me')).includes(dana.name), 'The kept sign-in is of somebody else.');
  await reloadAfterRestart(passing);
  await onPage(passing, 'login');
});

/* A page whose program was stopped and started goes on by itself once the program answers again, to the login page
   where its sign-in is gone: a reload asked for at that moment is cut off by the page's own navigation, which
   Playwright reports as net::ERR_ABORTED or as a page that is not attached (8 of the queue's runs from 14 to 20
   December). The reload is then asked for again, once that navigation has ended. */
async function reloadAfterRestart(page) {
  for (let attempt = 1; ; attempt++) {
    try {
      await page.reload();
      return;
    } catch (error) {
      if (attempt === 3 || !/ERR_ABORTED|frame was detached|Not attached to an active page/.test(String(error)))
        throw error;
      await page.waitForLoadState('load').catch(() => {});
    }
  }
}

await test('a forgotten password is set anew with the start code, which ends every sign-in of the account', async ({
  another,
  errors,
}) => {
  const signedIn = await arrive(await another(), errors, program);
  await signIn(signedIn, { ...dana, keep: true });
  await onPage(signedIn, 'projects');
  const else_ = await arrive(await another(), errors, program);
  await signIn(else_, lee);
  await onPage(else_, 'projects');

  const page = await arrive(await another(), errors, program);
  await page.click('[data-step=resetForm]');
  const fresh = newPassword();
  const set = async code => {
    await page.fill('#rs-email', dana.email);
    await page.fill('#rs-code', code);
    await page.fill('#rs-pw', fresh);
    await page.click('#resetForm [type=submit]');
  };
  /* knowing the email is not enough: the code is in the output of the program, on the computer itself */
  await set('ZZZZ-ZZZZ');
  await page.waitForSelector('#rs-msg:not([hidden])');
  assert(
    /start code is not right/.test(await page.textContent('#rs-msg')),
    'A wrong start code is not said to be wrong.',
  );
  await signedIn.reload();
  await onPage(signedIn, 'projects');

  await set(program.startCode);
  await page.waitForSelector('#loginForm:not([hidden])');
  assert(/new password is set/.test(await page.textContent('#lg-err')), 'The page does not say the password is set.');
  equal(await page.inputValue('#rs-pw'), '', 'the new password in its field afterwards');
  /* whoever was signed in with the old one no longer is, and nobody else is touched */
  await onPage(signedIn, 'login');
  await else_.reload();
  await onPage(else_, 'projects');
  /* the old password is a wrong one now, and the new one signs in */
  await signIn(page, dana);
  await page.waitForSelector('#lg-err.bad:not([hidden])');
  equal(await page.textContent('#lg-err'), WRONG, 'what the old password is answered');
  dana.password = fresh;
  await signIn(page, dana);
  await onPage(page, 'projects');
  assert((await page.textContent('#pj-me')).includes(dana.name), 'The new password signed somebody else in.');
});

await browser.close();
await program.stop();
process.exit(done('tests of signing in'));
