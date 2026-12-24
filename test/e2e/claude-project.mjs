/* The Claude Project Viewer in a browser on the program: node test/e2e/claude-project.mjs [name] (etalii.adp spec 119,
   T026). The program reads a Claude Code folder made of the tool's fixtures as the person's own: a new viewer shows
   nothing until a project is chosen in the Properties; then it lists the project's threads, newest first, a thread's
   conversation with its tool calls folded, a search and a state narrow the list; and a project of 500 threads, one of
   them 5,000 messages long, draws only the rows in sight and scrolls without long frames. It needs dist/ (npm run
   build). With SCREENSHOT=<image.png> it also takes the tool's image for the catalogue (docs/screenshots/readme.md):
   the online version reads no Claude project, so the image is taken on the program, over the fixtures. */
import '../git-settings.mjs';
import { cp, mkdir, readFile, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { expand, row } from './page.mjs';
import { assert, cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

const FIXTURES = 'src/tools/adp-users/ai-anthropic-project/0.0.1/tests/fixtures/claude';
const VIEWER = 'Claude sessions';
const FILE = 'claude-sessions.claude-project.yaml';
const HOUR = 3600;

/* the person's Claude Code folder: the fixtures, a day old, and a project of 500 threads where `big` asks for it */
async function claudeFolder(home, big) {
  const folder = join(home, '.claude');
  await cp(FIXTURES, folder, { recursive: true });
  const day = Date.now() / 1000 - 24 * HOUR;
  for (const [project, sessions] of Object.entries({
    '-home-me-shop': ['11111111-aaaa-4bbb-8ccc-000000000001', '11111111-aaaa-4bbb-8ccc-000000000002'],
    '-home-me-notes': ['22222222-aaaa-4bbb-8ccc-000000000003', '22222222-aaaa-4bbb-8ccc-000000000004'],
  })) {
    for (const [at, session] of sessions.entries()) {
      const when = day + at * HOUR;
      await utimes(join(folder, 'projects', project, `${session}.jsonl`), when, when);
    }
  }
  if (!big) {
    return;
  }
  const many = join(folder, 'projects', '-home-me-big');
  await mkdir(many, { recursive: true });
  for (let at = 0; at < 500; at++) {
    const id = `33333333-aaaa-4bbb-8ccc-${String(at).padStart(12, '0')}`;
    const count = at === 499 ? 5000 : 2;
    const lines = [];
    for (let line = 0; line < count; line++) {
      lines.push(
        JSON.stringify({
          type: line % 2 ? 'assistant' : 'user',
          uuid: `m${at}-${line}`,
          ...(line === 0 ? { cwd: '/home/me/big' } : {}),
          message: {
            role: line % 2 ? 'assistant' : 'user',
            content: line === 0 ? `Thread number ${at}` : `Message ${line} of thread ${at}, with **some** text.`,
          },
        }),
      );
    }
    await writeFile(join(many, `${id}.jsonl`), lines.join('\n') + '\n');
    const when = day - (500 - at) * 60;
    await utimes(join(many, `${id}.jsonl`), when, when);
  }
}

/* a clone of the Atlas Platform with a new Claude project item under AI, Prompts, which names no project */
async function withViewer(home) {
  const clone = await cloneOfExample(home, 'atlas-platform');
  const prompts = join(clone.folder, 'ai', 'prompts');
  await writeFile(
    join(prompts, FILE),
    "# A Claude project, shown by Plicea's Claude Project Viewer: project is the id of the project it shows, chosen in the Properties.\n",
  );
  const adp = await readFile(join(prompts, '.adp'), 'utf8');
  await writeFile(
    join(prompts, '.adp'),
    adp
      .replace('accepts: [', 'accepts: [adp/ai-anthropic-project, ')
      .replace(
        /(children:\n)/,
        `$1  - { id: cl4ud3pr0j3ctv13w3r000001, file: ${FILE}, name: "${VIEWER}", kind: adp/ai-anthropic-project@0.0.1 }\n`,
      ),
  );
  clone.git('add', '.');
  clone.git('commit', '--quiet', '-m', 'A Claude project viewer');
  return clone;
}

async function opened(another, errors, big = false) {
  const program = await startProgram();
  await claudeFolder(program.home, big);
  const clone = await withViewer(program.home);
  const page = await newPage(await another(), errors);
  await inIde(page, program, clone.folder);
  await expand(page, 'AI');
  await expand(page, 'Prompts');
  await row(page, VIEWER).click();
  return { program, clone, page };
}

/* chooses a project in the Properties' dropdown, by its id */
async function choose(page, id) {
  await page.locator('[data-panel="properties"] button[data-f="Project"]').click();
  await page.locator(`.pseek-list [data-value="${id}"]`).dispatchEvent('pointerdown');
  await page.locator('[data-panel="properties"] button[data-f="Project"]', { hasNotText: 'None' }).waitFor();
}

const threads = page => page.locator('#doc .cp-thread').evaluateAll(list => list.map(one => one.dataset.thread));

await test('a new viewer shows nothing until a project is chosen, then its threads and conversations', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await opened(another, errors);
  try {
    await row(page, VIEWER).dblclick();
    await page.locator('#doc .cp-empty[data-empty]').waitFor();
    /* the file as it was before the choice, which names no project */
    const text = await readFile(join(clone.folder, 'ai', 'prompts', FILE), 'utf8');
    await choose(page, '-home-me-shop');
    await page.locator('#doc .cp-thread').nth(1).waitFor();
    /* newest first: the session about the basket was changed an hour after the one about the total */
    equal(
      await threads(page),
      ['11111111-aaaa-4bbb-8ccc-000000000002', '11111111-aaaa-4bbb-8ccc-000000000001'],
      'the threads, newest first',
    );
    await page.locator('#doc .cp-thread', { hasText: 'Fix the checkout total' }).click();
    await page.locator('#doc .cp-msg').nth(3).waitFor();
    equal(await page.locator('#doc .cp-msg').count(), 4, 'the messages of the conversation');
    const tool = page.locator('#doc details.cp-tool').first();
    assert(!(await tool.evaluate(one => one.open)), 'a tool call is folded');
    await tool.locator('summary').click();
    assert(await tool.evaluate(one => one.open), 'a tool call unfolds');
    /* a search of the titles, and the state of the threads, narrow the list */
    await page.locator('#doc #cp-find').click();
    await page.locator('#doc .cp-list-bar input[aria-label="Search threads"]').fill('basket');
    equal((await threads(page)).length, 1, 'the threads a search leaves');
    await page.locator('#doc .cp-list-bar input[aria-label="Search threads"]').fill('');
    await page.locator('#doc .cp-state-filter').selectOption('running');
    equal((await threads(page)).length, 0, 'the threads at work');
    await page.locator('#doc .cp-state-filter').selectOption('');
    equal((await threads(page)).length, 2, 'every thread again');
    /* the choice is the file's: it names the project, and nothing else of it */
    await page.waitForTimeout(500);
    const written = await readFile(join(clone.folder, 'ai', 'prompts', FILE), 'utf8');
    assert(written !== text && /^project: "?-home-me-shop"?$/m.test(written), `the file names the project: ${written}`);
    assert(!/sk-ant|thread|message/i.test(written.replace(/^#.*$/m, '')), 'the file holds nothing of the threads');
  } finally {
    await program.stop();
  }
});

await test('the settings that name something on the computer say why once, beside the tool’s name', async ({
  another,
  errors,
}) => {
  const { program, page } = await opened(another, errors);
  try {
    await page.keyboard.press('Control+Alt+s');
    await page.locator('.st-page[data-page="Tools"]').click();
    await page.locator('.st-seg [data-level="project"]').click();
    await page.locator('button[aria-label="Open the settings of Claude Project Viewer"]').click();
    await page.locator('.st-panel:not([hidden]) .st-row').first().waitFor();
    const tool = page.locator('.st-tool', { has: page.locator('.st-panel:not([hidden])') });
    equal(await tool.locator('.st-panel .st-locked').count(), 0, 'the notes under the settings of the panel');
    const warn = tool.locator(':scope > .st-row .st-label [data-warn]');
    equal(await warn.count(), 1, 'the warnings beside the tool’s name');
    await warn.hover();
    await page.locator('.st-tip:not([hidden])', { hasText: 'names something on your own computer' }).waitFor();
  } finally {
    await program.stop();
  }
});

await test('500 threads and a thread of 5,000 messages scroll without long frames', async ({ another, errors }) => {
  const { program, page } = await opened(another, errors, true);
  try {
    await row(page, VIEWER).dblclick();
    await choose(page, '-home-me-big');
    await page.locator('#doc .cp-thread').first().waitFor({ timeout: 20000 });
    equal(await page.locator('#doc .cp-count').innerText(), '500 threads', 'the threads counted');
    const drawn = await page.locator('#doc .cp-thread').count();
    assert(drawn < 80, `only the rows in sight are drawn, not ${drawn}`);
    await page.locator('#doc .cp-thread', { hasText: 'Thread number 499' }).click();
    await page.locator('#doc .cp-msg').nth(4999).waitFor({ state: 'attached', timeout: 30000 });
    const long = await page.evaluate(async () => {
      const frames = [];
      const seen = new PerformanceObserver(list => frames.push(...list.getEntries().map(one => one.duration)));
      seen.observe({ type: 'longtask', buffered: false });
      const threads = document.querySelector('#doc .cp-threads');
      const talk = document.querySelector('#doc .cp-msgs');
      for (let step = 0; step < 30; step++) {
        threads.scrollTop = step * 500;
        talk.scrollTop = talk.scrollHeight - step * 2000;
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      }
      seen.disconnect();
      return frames.filter(one => one > 200);
    });
    equal(long, [], 'the frames longer than 200 ms while scrolling');
    const later = await page.locator('#doc .cp-thread').count();
    assert(later < 80, `scrolled, only the rows in sight are drawn, not ${later}`);
  } finally {
    await program.stop();
  }
});

if (process.env.SCREENSHOT) {
  await test('the image of the catalogue', async ({ errors }) => {
    const program = await startProgram();
    await claudeFolder(program.home, false);
    const clone = await withViewer(program.home);
    await writeFile(join(clone.folder, 'ai', 'prompts', FILE), 'project: -home-me-shop\nname: /home/me/shop\n');
    clone.git('commit', '--quiet', '-am', 'The shop');
    const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, colorScheme: 'dark' });
    try {
      const page = await newPage(context, errors);
      await inIde(page, program, clone.folder);
      await page.waitForTimeout(1000);
      for (let open = await page.locator('#tabs .tab .x').count(); open > 0; open--) {
        await page.locator('#tabs .tab .x').first().click();
        await page.waitForTimeout(100);
      }
      if (await page.getByText('HEAD (Current Branch)').isVisible()) {
        await page.locator('[data-tw="git"]').first().click();
      }
      await expand(page, 'AI');
      await expand(page, 'Prompts');
      await row(page, VIEWER).dblclick();
      await page.locator('#doc .cp-thread', { hasText: 'Fix the checkout total' }).click();
      await page.locator('#doc .cp-msg').nth(3).waitFor();
      await page.locator('#doc details.cp-tool summary').first().click();
      await page.mouse.move(1598, 998);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: process.env.SCREENSHOT });
    } finally {
      await context.close();
      await program.stop();
    }
  });
}

process.exit(done('Claude Project Viewer walks'));
