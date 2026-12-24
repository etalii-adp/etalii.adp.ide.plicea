/* The GitHub Actions canvas (src/tools/external/github/github-actions): node test/e2e/github-actions.mjs

   The workflows of the Atlas Platform show each on a canvas of its own, with their events, jobs and steps; jobs, steps
   and events are added from the Toolbox and the feet of the cards, renamed in place, made to wait for each other and
   taken away, and Undo puts each back; what a change does not touch in the file stays as it was; somebody new makes a
   workflow from nothing without an error; and a file that cannot be shown says so. It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { errorsTo, expand, KEYS, quiet, row, shownText, typed } from './page.mjs';
import { serve } from './serve.mjs';

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
let failed = 0;
const assert = (ok, message) => {
  if (!ok) {
    throw new Error(message);
  }
};

async function test(name, body) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, reducedMotion: 'reduce' });
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  try {
    await page.goto(site.url + 'ide/index.html?backend=browser');
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await quiet(page);
    await expand(page, 'GitHub');
    await expand(page, 'Workflows');
    await body(page);
    assert(!errors.length, errors.join('\n'));
    console.log(`ok - ${name}`);
  } catch (error) {
    failed++;
    if (process.env.SHOT) {
      await page.screenshot({ path: `${process.env.SHOT}-${failed}.png` });
    }
    console.log(
      `not ok - ${name}\n  ${String(error?.stack ?? error)
        .split('\n')
        .slice(0, 12)
        .join('\n  ')}`,
    );
  } finally {
    await context.close();
  }
}

const canvas = page => page.locator('#doc .gha');
const card = (page, job) => page.locator(`#doc [data-job="${job}"]`);
const steps = (page, job) => card(page, job).locator('.gha-step .gha-name');
const entry = (page, label) => page.locator('#toolbox').getByText(label, { exact: true }).first();
const menuItem = (page, label) =>
  page.locator('body > .menu .mi', { has: page.locator(`:scope > span:text-is("${label}")`) }).first();
const open = async (page, name) => {
  await row(page, name).dblclick();
  await page.locator('#tabs .on', { hasText: name }).waitFor();
  await canvas(page).waitFor();
  await page.locator('#doc [id$="-fit"]:visible, [id$="-fit"]:visible').first().click();
  await quiet(page);
};
const until = async (page, holds, what) => {
  const end = Date.now() + 10000;
  while (!(await holds())) {
    if (Date.now() > end) {
      throw new Error(what);
    }
    await page.waitForTimeout(50);
  }
};
const count = (page, locator, wanted, what) => until(page, async () => (await locator.count()) === wanted, what);
const middle = async locator => {
  const box = await locator.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const drag = async (page, from, to) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
};
const undo = page => page.keyboard.press(`${KEYS.mod}+z`);
const mode = (page, name) => page.locator(`#dm [data-dm="${name}"]`).click();
const fileOf = name => readFileSync(`examples/atlas-platform/.github/workflows/${name}.yml`, 'utf8');

await test('every workflow of the example shows on a canvas of its own', async page => {
  for (const [name, jobs, events] of [
    ['Build', 7, 4],
    ['Outputs', 6, 1],
    ['Release', 4, 1],
    ['Winget', 1, 2],
    ['Coverage', 2, 1],
    ['Diagnose', 2, 1],
  ]) {
    await open(page, name);
    await count(page, page.locator('#doc .gha-job'), jobs, `${name} does not show ${jobs} jobs`);
    await count(page, page.locator('#doc .gha-start .gha-row'), events, `${name} does not show ${events} events`);
    await count(page, page.locator('#doc .gha-error, #doc .gha-warning'), 0, `${name} shows something wrong`);
  }
});

await test('a job and a step are added, renamed in place, made to wait and taken away again', async page => {
  await open(page, 'Release');
  await entry(page, 'Job').dblclick();
  await count(page, page.locator('#doc .gha-job'), 5, 'no job is added');
  const job = card(page, 'new-job');
  await job.waitFor();
  await page.keyboard.press('Escape');
  await job.locator('.gha-head .gha-press').click();
  await page.keyboard.press('F2');
  await typed(page, '');
  await page.keyboard.press(KEYS.all);
  await page.keyboard.type('Tell the team');
  await page.keyboard.press('Enter');
  await job.locator('.gha-head', { hasText: 'Tell the team' }).waitFor();
  await job.locator('.gha-foot').click();
  await menuItem(page, 'Run Commands').click();
  /* its name is typed at once */
  await typed(page, '');
  await page.keyboard.press(KEYS.all);
  await page.keyboard.type('Say it');
  await page.keyboard.press('Enter');
  await until(
    page,
    async () => (await steps(page, 'new-job').allTextContents()).join() === 'Check out the code,Say it',
    'no step is added',
  );
  await page.locator('[id$="-fit"]:visible').first().click();
  await page.waitForTimeout(300);
  const lines = await page.locator('#doc .gha-hit').count();
  await drag(page, await middle(card(page, 'production').locator('.gha-port')), await middle(job.locator('.gha-head')));
  await count(page, page.locator('#doc .gha-hit'), lines + 1, 'the job does not wait');
  await undo(page);
  await count(page, page.locator('#doc .gha-hit'), lines, 'Undo does not take the line away');
  await job.locator('.gha-head .gha-press').click();
  await page.keyboard.press('Delete');
  await count(page, page.locator('#doc .gha-job'), 4, 'the job is not taken away');
  await mode(page, 'text');
  await until(
    page,
    async () => (await shownText(page)).trimEnd() === fileOf('release').trimEnd(),
    'the file is not as it was',
  );
});

await test('a step is dragged to another place, and Undo puts it back', async page => {
  await open(page, 'Diagnose');
  const names = () => steps(page, 'runs').allTextContents();
  const was = await names();
  await drag(page, await middle(steps(page, 'runs').nth(1)), await middle(steps(page, 'runs').nth(3)));
  await until(page, async () => (await names()).indexOf(was[1]) > 1, 'the step does not move');
  assert((await names()).length === was.length, 'a step is lost');
  await undo(page);
  await until(page, async () => (await names()).join() === was.join(), 'Undo does not put the step back');
});

await test('the Properties change a job, and what is wrong shows in the Problems', async page => {
  await open(page, 'Release');
  await card(page, 'production').locator('.gha-head .gha-press').click();
  const field = page.locator('[data-panel="properties"] input:visible').first();
  await field.waitFor();
  await field.fill('Go live');
  await field.press('Enter');
  await card(page, 'production').locator('.gha-head', { hasText: 'Go live' }).waitFor();
  await mode(page, 'text');
  await until(page, async () => (await shownText(page)).includes('    name: Go live'), 'the file has no new name');
  /* a job that waits for one there is not, typed in the text */
  await page.locator('#doc .code').first().click();
  await page.keyboard.press(KEYS.all);
  await page.keyboard.insertText(
    'name: Release\non: push\njobs:\n  build:\n    needs: nowhere\n    runs-on: ubuntu-latest\n    steps:\n      - run: ls\n',
  );
  await mode(page, 'diagram');
  await page.locator('#doc .gha-error').first().waitFor();
  await page.locator('[data-tw="problems"]').first().click();
  await page.locator('[data-panel="problems"] .prb > button', { hasText: 'nowhere' }).first().waitFor();
  /* and a text that is no YAML says so in place of the canvas */
  await mode(page, 'text');
  await page.locator('#doc .code').first().click();
  await page.keyboard.press(KEYS.all);
  await page.keyboard.insertText('name: [Release\n');
  await mode(page, 'diagram');
  await page.locator('#doc').getByText('This file cannot be shown on a canvas.').waitFor();
});

await test('somebody new makes a workflow from nothing', async page => {
  await row(page, 'Workflows').click({ button: 'right' });
  await menuItem(page, 'New').click();
  await menuItem(page, 'New').locator('.menu > .mi', { hasText: 'GitHub Actions' }).click();
  await typed(page, 'Nightly');
  await page.keyboard.press('Enter');
  await row(page, 'Nightly').click();
  await canvas(page).waitFor();
  await quiet(page);
  if (process.env.SHOT) {
    await page.screenshot({ path: `${process.env.SHOT}-new.png` });
  }
  await page.locator('#doc .gha-start .gha-head', { hasText: 'Nightly' }).waitFor();
  await count(page, page.locator('#doc .gha-error, #doc .gha-warning'), 0, 'a new workflow shows something wrong');
  await page.locator('#doc .gha-start .gha-foot').click();
  await page.locator('body > .menu .mi', { hasText: 'At times of the day' }).click();
  await page.locator('#doc .gha-start .gha-row', { hasText: 'Schedule' }).waitFor();
  await count(page, page.locator('#doc .gha-error, #doc .gha-warning'), 0, 'an added event is wrong');
});

await browser.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
