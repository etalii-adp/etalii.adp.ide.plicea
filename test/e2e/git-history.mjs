/* Git history in the program, as a person uses it: they open a repository Plicea holds nothing of but its root, add the
   tool to it, watch its history play, go to another day on the timeline, look at it another way and move it by hand,
   which is a way of its own, and take the tool away again. With SCREENSHOT=<file> it takes the image of the tool
   instead, as node test/e2e/git-history.mjs (docs/screenshots/readme.md). */
import '../git-settings.mjs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { makeHistory } from '../support/git-example.mjs';
import { row } from './page.mjs';
import { assert, equal, inIde, newPage, runner, startProgram } from './program.mjs';

const image = process.env.SCREENSHOT;
const browser = await chromium.launch();
const { test, done } = runner(browser);

const chosen = async (page, ...labels) => {
  await row(page, 'Grid services').click({ button: 'right' });
  for (const label of labels.slice(0, -1)) {
    await page.locator('.menu').getByText(label, { exact: true }).hover();
  }
  await page.locator('.menu').getByText(labels.at(-1), { exact: true }).click();
};
const read = page => page.locator('#doc .gh[data-reading="false"]').waitFor();
/* goes to a place on the timeline, and waits until the files of that day were read. The reading is watched from before
   the slider moves, since a small repository is read sooner than a look from here would see it begin. */
const slide = (page, place) =>
  page.getByRole('slider', { name: 'Timeline' }).evaluate(
    (input, to) =>
      new Promise((done, failed) => {
        const view = document.querySelector('#doc .gh');
        let began = false;
        const late = setTimeout(() => {
          failed(new Error('The files of the day were not read.'));
        }, 8000);
        const watch = new MutationObserver(changes => {
          began ||= view.dataset.reading === 'true' || changes.some(change => change.oldValue === 'true');
          if (began && view.dataset.reading === 'false') {
            clearTimeout(late);
            watch.disconnect();
            done();
          }
        });
        watch.observe(view, { attributes: true, attributeFilter: ['data-reading'], attributeOldValue: true });
        input.value = String(to);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }),
    place,
  );
const daySaid = async page => Date.parse(await page.locator('#doc .gh-day').innerText());
const filesSaid = async page => Number.parseInt(await page.locator('#doc .gh-files').innerText(), 10);

await test('the history of a repository is played in a view of it, followed or by hand', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  try {
    const folder = join(program.home, 'grid-services');
    const made = makeHistory(folder);
    const context = await (image
      ? browser.newContext({ viewport: { width: 1600, height: 1000 }, colorScheme: 'dark' })
      : another());
    const page = await newPage(context, errors);
    await inIde(page, program, folder);

    await chosen(page, 'Add Tool', 'Git history');
    await row(page, 'Grid services').dblclick();
    await page.locator('button:has-text("History")').first().click();
    await read(page);
    equal(await filesSaid(page), made.files, 'the files there are now');
    assert((await readFile(join(folder, '.adp'), 'utf8')).includes('adp/code-git-history'), 'the tool is kept');

    /* another day, and on from there */
    const last = await daySaid(page);
    await slide(page, 300);
    const then = await daySaid(page);
    assert(then < last && (await filesSaid(page)) < made.files, 'the repository as it was');
    const play = page.locator('#doc .gh-play');
    await play.click();
    await page.locator('#doc .gh[data-playing="true"]').waitFor();
    await page.waitForFunction(from => Date.parse(document.querySelector('#doc .gh-day').textContent) > from, then);
    if (image) {
      await page.waitForTimeout(16000);
      await play.click();
      await page.locator('button[data-hide]:visible').last().click();
      await page.waitForTimeout(3000);
      await page.screenshot({ path: image });
      return;
    }

    /* less than a day in a second shows the time as well */
    const speed = page.getByRole('combobox', { name: 'Speed' });
    const usual = await speed.inputValue();
    for (const label of ['12 hours per second', '1 hour per second', '1 minute per second']) {
      await speed.selectOption({ label });
      assert(/\d{4}, \d\d:\d\d$/.test(await page.locator('#doc .gh-day').textContent()), label);
    }
    await speed.selectOption(usual);

    /* the files in the colours of who changed them last, and the legend with them */
    await page.getByRole('combobox', { name: 'Colour files by' }).selectOption('person');
    await page.locator('#doc .gh-legend').getByText('Noor Haddad').waitFor();
    await page.locator('#doc .gh-legend').getByText('Still reading').waitFor({ state: 'detached' });
    equal(await page.locator('#doc .gh-legend').getByText('.cs', { exact: true }).count(), 0, 'types in the legend');

    /* the ways to look: one is on, and the wheel over the picture is by hand */
    const on = () => page.locator('#doc .gh-modes .on').innerText();
    equal((await on()).trim(), 'Fit All', 'the way it is looked at first');
    for (const mode of ['Track Changes', 'Fit Latest Changes', 'Follow Contributor']) {
      await page.locator('#doc .gh-modes').getByRole('button', { name: mode }).click();
      equal((await on()).trim(), mode, 'the way that was chosen');
    }
    await page.locator('#doc .gh-canvas').hover();
    await page.mouse.wheel(0, -300);
    await page.locator('#doc .gh-modes .on', { hasText: 'Manual' }).waitFor();
    /* Space holds it where it is, as Pause does */
    await page.locator('#doc .gh-canvas').press(' ');
    await page.locator('#doc .gh[data-playing="false"]').waitFor();

    await chosen(page, 'Remove Tool', 'Git history');
    await page.locator('#doc .gh').waitFor({ state: 'detached' });
    assert(!(await readFile(join(folder, '.adp'), 'utf8')).includes('code-git-history'), 'the tool is taken away');
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('Git history walks'));
