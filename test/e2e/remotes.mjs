/* The warning of a repository that goes nowhere (etalii.adp spec 106, T009; FR-010 to FR-012, SC-002): while the
   project's repository has no remote the status bar says so in every view; a remote added in a terminal takes the
   warning away within two seconds, removing the last one brings it back, and pressing it sets a remote up. */
import '../git-settings.mjs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { chromium } from 'playwright';
import {
  assert,
  cloneOfExample,
  createAccount,
  equal,
  inIde,
  newPage,
  newPassword,
  onPage,
  open,
  ready,
  runner,
  startProgram,
} from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

/* within how long the warning follows what git says (SC-002) */
const SOON = 2000;
const WARNING = 'No remote: commits stay on this computer';

/* what the warning of the status bar says, or nothing where it shows none */
const warning = async page => {
  const shown = page.locator('#st-remote');
  return (await shown.count()) ? (await shown.textContent()).trim() : '';
};
async function warns(page, expected, what, within = SOON) {
  const until = Date.now() + within;
  for (;;) {
    const now = await warning(page);
    if (now === expected) return;
    if (Date.now() > until) equal(now, expected, `${what}, within ${within} ms`);
    await new Promise(next => setTimeout(next, 25));
  }
}

await test('the status bar warns while the repository has no remote, follows a terminal, and sets a remote up when pressed', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    equal(clone.git('remote').trim(), '', 'the remotes of a new clone of the example');
    const page = await newPage(await another(), errors);
    await inIde(page, program, clone.folder);
    await warns(page, WARNING, 'the warning of a repository with no remote', 15000);

    /* it stays in every view: another tool window, and the Git one */
    for (const tool of ['git', 'problems']) {
      await page.locator(`#status [data-tw="${tool}"]`).click();
      await warns(page, WARNING, `the warning with the ${tool} tool window open`);
    }

    /* a terminal adds a remote, and removes it again */
    clone.git('remote', 'add', 'origin', 'https://example.org/atlas.git');
    await warns(page, '', 'the warning after a terminal added a remote');
    clone.git('remote', 'remove', 'origin');
    await warns(page, WARNING, 'the warning after a terminal removed the last remote');

    /* pressed, it asks for the remote, origin to start with */
    await page.locator('#st-remote').click();
    equal(await page.locator('.dlg #rm-n').inputValue(), 'origin', 'the name the set-up starts with');
    await page.locator('.dlg #rm-a').fill('https://example.org/atlas-platform.git');
    await page.locator('.dlg .btn.pri').click();
    await warns(page, '', 'the warning after a remote was set up from it');
    equal(
      clone.git('remote', '-v').trim().split('\n')[0],
      'origin\thttps://example.org/atlas-platform.git (fetch)',
      'what git in a terminal says of the remote that was set up',
    );

    /* an address with a password in it is refused, and nothing is added */
    clone.git('remote', 'remove', 'origin');
    await warns(page, WARNING, 'the warning once the remote is gone again');
    await page.locator('#st-remote').click();
    await page.locator('.dlg #rm-a').fill('https://dana:secret@example.org/atlas-platform.git');
    await page.locator('.dlg .btn.pri').click();
    /* git is never asked: the address is refused in words */
    await page.locator('body > .toast', { hasText: 'password or a token' }).waitFor();
    equal(clone.git('remote').trim(), '', 'the remotes after an address with a password in it');
    await warns(page, WARNING, 'the warning after a refused address');
  } finally {
    await program.stop();
  }
});

/* what git in a terminal says of the remotes of a folder */
const remotesOf = folder => execFileSync('git', ['remote', '-v'], { cwd: folder, encoding: 'utf8' }).trim();

await test('the wizard asks where the repository goes: a hosting service, another address or not now, each as git then says', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  try {
    const page = await newPage(await another(), errors);
    await open(page, program, 'login/');
    await onPage(page, 'login');
    await createAccount(page, {
      name: 'Dana Lee',
      email: 'dana@example.test',
      password: newPassword(),
      code: program.startCode,
    });
    await onPage(page, 'projects');
    /* makes a project, with what was chosen at the last step, and says where it is */
    const make = async (name, choose) => {
      await open(page, program, 'wizard/');
      await ready(page);
      await page.locator('[data-size="console"]').click();
      while ((await page.locator('.wz-step.on').evaluate(step => step.lastChild.textContent)) !== 'Name and location')
        await page.locator('.wz [data-next]').click();
      await page.locator('#wz-name').fill(name);
      const folder = join(program.home, name.toLowerCase().replace(/ /g, '-'));
      await page.locator('#wz-path').fill(folder);
      await page.locator('.wz [data-next]').click();
      equal(await page.locator('.rs-host.on').getAttribute('data-host'), 'none', 'what the last step starts with');
      await choose();
      equal(await page.locator('.wz [data-next]').innerText(), 'Create Project', 'what the last step offers');
      await page.locator('.wz [data-next]').click();
      await onPage(page, 'ide');
      return folder;
    };

    /* GitHub: the owner, and the repository named after the project; the address and the page for a new one follow */
    const github = await make('Harbour Logistics', async () => {
      await page.locator('[data-host="github"]').click();
      await page.locator('#wz-f-owner').fill('dana-lee');
      equal(await page.locator('#wz-f-name').inputValue(), 'Harbour-Logistics', 'the name the repository gets');
      equal(
        await page.locator('#wz-remote').inputValue(),
        'https://github.com/dana-lee/Harbour-Logistics.git',
        'the address the set-up shows',
      );
      equal(
        await page.locator('[data-new-repository]').getAttribute('href'),
        'https://github.com/new?name=Harbour-Logistics&owner=dana-lee',
        "the link to GitHub's page for a new repository",
      );
      equal(await page.locator('[data-new-repository]').getAttribute('target'), '_blank', 'where that page opens');
    });
    equal(
      remotesOf(github),
      'origin\thttps://github.com/dana-lee/Harbour-Logistics.git (fetch)\norigin\thttps://github.com/dana-lee/Harbour-Logistics.git (push)',
      'the remote of the project made for GitHub',
    );
    await warns(page, '', 'the warning of a project whose repository goes somewhere');

    /* Azure DevOps names the repository on its page by hand; the address can be changed before it is written */
    const azure = await make('Tide Tables', async () => {
      await page.locator('[data-host="azure"]').click();
      await page.locator('#wz-f-organization').fill('contoso');
      await page.locator('#wz-f-project').fill('Harbour');
      assert(
        /and name it Tide-Tables/.test(await page.locator('.rs-new').innerText()),
        'the name to type at Azure DevOps',
      );
      /* a field that is missing is said, and nothing is made */
      await page.locator('#wz-f-project').fill('');
      await page.locator('.wz [data-next]').click();
      equal(await page.locator('#wz-rerr').innerText(), 'Fill in the project of the address.', 'a field left out');
      await page.locator('#wz-remote').fill('https://dev.azure.com/contoso/Harbour/_git/tides');
    });
    equal(
      remotesOf(azure).split('\n')[0],
      'origin\thttps://dev.azure.com/contoso/Harbour/_git/tides (fetch)',
      'the remote that was typed',
    );

    /* another address, refused with a password in it */
    const other = await make('Slow Boat', async () => {
      await page.locator('[data-host="other"]').click();
      await page.locator('#wz-remote').fill('https://dana:secret@example.org/boat.git');
      await page.locator('.wz [data-next]').click();
      assert(/password or a token/.test(await page.locator('#wz-rerr').innerText()), 'what is said of a password');
      await page.locator('#wz-remote').fill('git@example.org:boat.git');
    });
    equal(remotesOf(other).split('\n')[0], 'origin\tgit@example.org:boat.git (fetch)', 'the remote of another address');

    /* not now: no remote, and the warning */
    const none = await make('Closed Door', async () => undefined);
    equal(remotesOf(none), '', 'the remotes of a project made with Not now');
    await warns(page, WARNING, 'the warning of a project made with Not now', 15000);
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of the warning of a repository that goes nowhere'));
