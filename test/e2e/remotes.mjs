/* The warning of a repository that goes nowhere (etalii.adp spec 106, T009; FR-010 to FR-012, SC-002): while the
   project's repository has no remote the status bar says so in every view; a remote added in a terminal takes the
   warning away within two seconds, removing the last one brings it back, and pressing it sets a remote up. */
import '../git-settings.mjs';
import { chromium } from 'playwright';
import { assert, cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';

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
    await page.locator('body > .toast').first().waitFor();
    assert(
      /password or a token/.test(await page.locator('body > .toast').first().textContent()),
      'what is said of a password',
    );
    equal(clone.git('remote').trim(), '', 'the remotes after an address with a password in it');
    await warns(page, WARNING, 'the warning after a refused address');
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of the warning of a repository that goes nowhere'));
