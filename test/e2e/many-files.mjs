/* A folder with ten thousand files in a repository with ten thousand commits, in a browser on the program (SC-013): node
   test/e2e/many-files.mjs. The project opens and the folder opens with the first screen of the Explorer there within two
   seconds, the rows are drawn as they are scrolled to, what is wrong in one of the files is in the Problems once the
   files were looked at, and the log shows its first screen within two seconds and is read on from there. */
import '../git-settings.mjs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { COMMITS, FILES, fileOf, LEVEL, makeLarge, nameOf } from '../git/large.mjs';
import { expand, opened, row } from './page.mjs';
import {
  assert,
  createAccount,
  equal,
  newHome,
  newPage,
  newPassword,
  onPage,
  open,
  openFolder,
  runner,
  startProgram,
} from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);
/* within how long a first screen shows (SC-013) */
const SOON = 2000;
/* the file that holds a conflict */
const CONFLICT = FILES - 1;
/* Waits until an element shows that holds a text, looking at every frame of the page, also where it
   goes to another page meanwhile. A locator that waits looks again after steps of up to half a second, which would be
   counted as time the page took. */
const drawn = (page, selector, text = '') =>
  page.waitForFunction(
    ([wanted, says]) =>
      [...document.querySelectorAll(wanted)].some(
        one => one.checkVisibility() && (one.textContent ?? '').includes(says),
      ),
    [selector, text],
  );

const logOf = page => page.locator('[data-panel="git"]');

/* The project opens for the first time, in a program of its own: the Explorer shows its first screen, and the log of ten
   thousand commits shows its own, the newest hundred as git in a terminal orders them, counted from when the project was
   asked for as well. The files of the project are looked at meanwhile, and give way to what the page asks for
   (activity.ts). */
async function openedFirst(folder, context, errors) {
  const program = await startProgram();
  try {
    const page = await newPage(context, errors);
    await open(page, program, 'login/');
    await onPage(page, 'login');
    await createAccount(page, {
      name: 'Dana Lee',
      email: 'dana@example.test',
      password: newPassword(),
      code: program.startCode,
    });
    await onPage(page, 'projects');
    await openFolder(page, folder);
    await page.locator('.pj-row').first().waitFor();
    const started = Date.now();
    await page.locator('.pj-row').first().dblclick();
    await drawn(page, '#tree .row .nm', 'Large');
    const took = { 'opening the project': Date.now() - started };
    if (!(await logOf(page).isVisible())) {
      await page.locator('[data-tw="git"]').first().click();
    }
    await drawn(page, '#g-rows .g-row');
    took['showing the log of the project that opens'] = Date.now() - started;
    return { program, page, took };
  } catch (error) {
    await program.stop();
    throw error;
  }
}
/* A project opens for the first time only once, so one measurement says as much of how busy the computer was as of the
   program: a runner of GitHub took from 1461 to 2075 ms for the same code. One that took longer than it may is opened
   again in a new program that never saw it, and it is too slow where it was each time. */
const TRIES = 3;
async function openedSoon(folder, another, errors) {
  for (let tries = 1; ; tries++) {
    const context = await another();
    const at = await openedFirst(folder, context, errors);
    const late = Object.entries(at.took).filter(([, ms]) => ms > SOON);
    if (!late.length) {
      return at;
    }
    const says = late.map(([what, ms]) => `${what} took ${ms} ms, longer than ${SOON} ms`).join(', ');
    console.log(`      ${says} (time ${tries} of ${TRIES})`);
    await context.close();
    await at.program.stop();
    assert(tries < TRIES, `${says}, each of ${TRIES} times.`);
  }
}

await test(`a folder with ${FILES} files in a repository with ${COMMITS} commits opens, and stays usable`, async ({
  another,
  errors,
}) => {
  const { folder, git } = await makeLarge(join(await newHome(), 'large'), FILES, CONFLICT, COMMITS);
  equal(Number(git('rev-list', '--count', 'HEAD').trim()), COMMITS, 'the commits of the repository');
  const { program, page, took } = await openedSoon(folder, another, errors);
  try {
    const within = async (what, run) => {
      const started = Date.now();
      await run();
      took[what] = Date.now() - started;
      assert(took[what] <= SOON, `${what} took ${took[what]} ms, longer than ${SOON} ms.`);
    };
    const log = logOf(page);
    const subjects = () => page.locator('#g-rows .g-row .msg').allTextContents();
    const told = (...args) =>
      git('log', '--format=%s', ...args)
        .split('\n')
        .filter(Boolean);
    equal(await subjects(), told('-n', '100'), 'the first screen of the log');
    await expand(page, 'Large');
    await row(page, LEVEL).waitFor();
    /* the folder opens: its first files show, and of ten thousand rows only the ones near the screen are drawn */
    await within('opening the folder', async () => {
      await row(page, LEVEL).locator('.tw').click();
      await row(page, nameOf(1)).waitFor();
    });
    const rows = await page.locator('#tree .row').count();
    assert(rows < 500, `${rows} rows are drawn at once.`);
    const high = await page.locator('#tree').evaluate(tree => tree.scrollHeight / tree.clientHeight);
    assert(high > 100, 'The tree is not as high as its rows are, so its scroll bar does not say how many there are.');

    /* scrolled to the end, the last rows are drawn, and to the middle, the ones there */
    await within('scrolling to the end', async () => {
      await page.locator('#tree').evaluate(tree => (tree.scrollTop = tree.scrollHeight));
      await row(page, nameOf(FILES)).waitFor();
    });
    await within('scrolling to the middle', async () => {
      await page.locator('#tree').evaluate(tree => (tree.scrollTop = tree.scrollHeight / 2));
      await row(page, nameOf(FILES / 2)).waitFor();
    });
    assert((await row(page, nameOf(1)).count()) === 0, 'The rows that were scrolled away from are still drawn.');

    /* a file opens as text, and the keys go from row to row, also to rows that are not drawn yet */
    await within('opening a file', async () => {
      await row(page, nameOf(FILES / 2)).click();
      await drawn(page, '#doc .code, #doc .rich-doc', nameOf(FILES / 2));
    });
    await within('going down a row', async () => {
      await page.locator('#tree').press('ArrowDown');
      await opened(page, nameOf(FILES / 2 + 1)).waitFor();
    });
    await within('going to the last row', async () => {
      await page.locator('#tree').evaluate(tree => (tree.scrollTop = tree.scrollHeight));
      await row(page, nameOf(FILES)).click();
      await page.locator('#tree').evaluate(tree => (tree.scrollTop = 0));
      await row(page, nameOf(1)).waitFor();
      /* the selected row is not drawn now: the key goes up from it all the same, and brings it into view */
      await page.locator('#tree').press('ArrowUp');
      await opened(page, nameOf(FILES - 1)).waitFor();
      await row(page, nameOf(FILES - 1)).waitFor();
    });
    assert(
      await row(page, nameOf(FILES - 1)).evaluate(one => one.classList.contains('sel')),
      'The row the key went to is not the selected one.',
    );

    /* what is wrong in one of the ten thousand files is in the Problems, although nobody waited for all of them */
    await page.locator('[data-tw="problems"]').first().click();
    await page
      .locator('[data-panel="problems"] .prb > button', { hasText: `many/${fileOf(CONFLICT)} holds a conflict` })
      .waitFor({ timeout: 20000 });
    await page.locator('#doc-disabled', { hasText: 'holds a conflict' }).waitFor();

    /* scrolled to its end, the log reads the commits that follow */
    if (!(await log.isVisible())) {
      await page.locator('[data-tw="git"]').first().click();
    }
    await within('reading on in the log', async () => {
      await page.locator('#g-rows').evaluate(rows => rows.scrollTo(0, rows.scrollHeight));
      await page.locator('#g-rows .g-row').nth(199).waitFor();
    });
    equal(await subjects(), told('-n', '200'), 'the log after it was scrolled to the end of its first part');
    await page.locator('#g-rows').evaluate(rows => rows.scrollTo(0, 0));
    /* the commit that has every file lists the first of them and says how many more it has: the items of ten
       thousand files are not all asked for because the log shows that commit */
    const listed = async (files, more) => {
      await page.locator('#g-more', { hasText: more }).waitFor();
      const count = await page.locator('#g-det .g-file').count();
      assert(count === files, `${count} files of the commit are listed where ${files} were expected.`);
    };
    await listed(200, `${(FILES + 2 - 200).toLocaleString('en-US')} more files…`);
    await page.click('#g-more');
    await listed(400, `${(FILES + 2 - 400).toLocaleString('en-US')} more files…`);
    /* looked at again after another commit, it lists its first files as before */
    git('commit', '--quiet', '--allow-empty', '-m', 'Next');
    await page.locator('#g-det h6', { hasText: 'Next' }).waitFor();
    await page.locator('#g-rows .g-row', { hasText: `${FILES} files in one folder` }).click();
    await listed(200, `${(FILES + 2 - 200).toLocaleString('en-US')} more files…`);
    console.log(
      '      ' +
        Object.entries(took)
          .map(([what, ms]) => `${what} ${ms} ms`)
          .join(', '),
    );
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of a large folder in a browser'));
