/* The free notes of the diagrams in the online version of Plicea: on a new diagram of every kind that has them, a note
   comes from the Toolbox, is typed in, dragged, moved with an arrow, changed in the Properties, taken away and brought back,
   and comes from the menu of the canvas where that was opened.
   node test/e2e/notes.mjs [part of a kind's name] [folder to put a picture of each in] */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { atRest, chooseNew, errorsTo, expand, row, typed } from './page.mjs';
import { serve } from './serve.mjs';

const KINDS = [
  'Agent behavior modeling',
  'Cascading dependency graph',
  'Causal loop diagram',
  'Chemistry structural formula',
  'Dependency graph',
  'Gartner hype cycle graph',
  'Gartner technology radar',
  'GitHub Actions',
  'Graph view',
  'Mind map',
  'Organization structure',
  'Path dependency graph',
  'Sankey diagram',
  'Scribbles',
  'SDG evaluation',
  'Socio-technical configuration',
  'Target audience personas diagram',
  'Tension graph',
  'Timeline',
  'Values compass',
  'Wardley map',
];
const [only = '', pictures] = process.argv.slice(2);
const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
const errors = [];
let failed = 0;
const fail = message => {
  throw new Error(message);
};
async function until(check, what, within = 6000) {
  const end = Date.now() + within;
  while (!(await check())) {
    if (Date.now() > end) {
      fail(what);
    }
    await new Promise(done => setTimeout(done, 50));
  }
}

const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, reducedMotion: 'reduce' });
const page = await context.newPage();
page.setDefaultTimeout(8000);
errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
await page.goto(`${site.url}ide/index.html?backend=browser`);
await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 60000 });
await row(page, 'GitHub').waitFor({ timeout: 60000 });

const chosen = KINDS.filter(one => one.toLowerCase().includes(only.toLowerCase()));

const notes = page.locator('#doc .nheld .note');
const boxOf = async note => (await note.boundingBox()) ?? fail('the note does not show');
const undo = () => page.keyboard.press('ControlOrMeta+z');

/* the kinds that show nothing by themselves, with the example of Atlas they are seen on: where it is, its name, and the way
   of showing it that has notes */
const EXAMPLES = {
  'Graph view': { levels: ['Ontology', 'Grid knowledge graph'], name: 'Regions and feeders' },
  'SDG evaluation': { levels: ['Documentation'], name: 'Energy resolution and the SDGs', way: 'Ring' },
};
async function openedExample({ levels, name, way }) {
  for (const level of levels) {
    await expand(page, level);
  }
  await row(page, name).dblclick();
  if (way) {
    await page.locator('#dm button', { hasText: way }).click();
  }
  await page.locator('#doc .dg').first().waitFor({ timeout: 20000 });
}
/* a new diagram of a kind, open */
async function openedNew(kind, name) {
  /* the group they are made in accepts it */
  await row(page, 'GitHub').click({ button: 'right' });
  await page.locator('body > .menu > .mi', { has: page.locator(':scope > span:text-is("Accepted Tools")') }).click();
  await page
    .locator('.apick .ap-kind', { hasText: new RegExp(`^${kind}$`) })
    .locator('input')
    .check();
  await page.keyboard.press('Escape');
  /* what a group accepts reaches the storage on its own time, so it is asked again until it offers the kind */
  const line = page.locator('.apick .ap-kind').filter({ hasText: new RegExp(`^${kind}$`) });
  for (let times = 0; times < 8 && !(await line.count()); times++) {
    await page.keyboard.press('Escape');
    await row(page, 'GitHub').click({ button: 'right' });
    await chooseNew(page, 'Search');
    await page.locator('#ap-q').fill(kind);
    await line.waitFor({ timeout: 1000 }).catch(() => undefined);
  }
  await line.click();
  await typed(page, name);
  await page.keyboard.press('Enter');
  await row(page, name).dblclick();
  await page.locator('#doc .dg').first().waitFor({ state: 'attached' });
}

async function walk(kind) {
  const example = EXAMPLES[kind];
  await (example ? openedExample(example) : openedNew(kind, `${kind} noted`));
  const toolbox = page.locator('#place-right-top');
  const held = await notes.count();

  await toolbox.getByText('Note', { exact: true }).last().dblclick();
  await until(async () => (await notes.count()) === held + 1, 'the Toolbox adds no note');
  const note = page.locator('#doc .nheld .note.on');
  await note.waitFor();
  await note.dblclick();
  await page.locator('#doc .nheld textarea:focus').waitFor();
  await page.keyboard.type('Ask **everyone**');
  await page.keyboard.press('Escape');
  await until(
    async () => (await notes.last().innerText()).includes('Ask everyone'),
    'the note does not say what was typed',
  );

  const from = await boxOf(notes.last());
  const grip = { x: from.x + from.width / 2, y: from.y + from.height - 24 };
  await page.mouse.move(grip.x, grip.y);
  await page.mouse.down();
  await page.mouse.move(grip.x + 30, grip.y - 20, { steps: 4 });
  await page.mouse.move(grip.x + 60, grip.y - 40, { steps: 4 });
  await page.mouse.up();
  await until(async () => Math.abs((await boxOf(notes.last())).x - from.x - 60) < 8, 'a drag does not move the note');
  /* a plane that is laid out around its notes, as a mind map's, moves once the note is let go */
  await atRest(page, notes.last());
  const moved = await boxOf(notes.last());
  await page.keyboard.press('Shift+ArrowRight');
  await until(async () => (await boxOf(notes.last())).x > moved.x + 1, 'an arrow does not move the note');

  await page
    .locator('#place-right-top, #place-right-bottom, #panels')
    .getByText('Markdown', { exact: false })
    .first()
    .waitFor();
  if (pictures) {
    await page.screenshot({ path: `${pictures}/${kind.replaceAll(' ', '-').toLowerCase()}.png` });
  }

  await page.keyboard.press('Delete');
  await until(async () => (await notes.count()) === held, 'Delete does not take the note away');
  await undo();
  await until(async () => (await notes.count()) === held + 1, 'undo does not bring the note back');

  /* the menu of the canvas, opened on a spot nothing is on */
  const spot = await page.evaluate(() => {
    const surface = document.querySelector('#doc .surf, #doc [data-notes]');
    const box = surface.getBoundingClientRect();
    for (let y = box.bottom - 30; y > box.top + 60; y -= 15) {
      for (let x = box.left + 30; x < box.right - 260; x += 25) {
        const on = document.elementFromPoint(x, y);
        if (on && (on === surface || on.matches('.dg, .dg > svg, .surf svg, #sc-surface'))) {
          return { x, y };
        }
      }
    }
    return undefined;
  });
  if (!spot) {
    fail('no empty spot on the canvas');
  }
  await page.mouse.click(spot.x, spot.y, { button: 'right' });
  await page.locator('body > .menu > .mi', { hasText: 'Add Note' }).click();
  await until(async () => (await notes.count()) === held + 2, 'the menu adds no note');
}

for (const kind of chosen) {
  try {
    await walk(kind);
    if (errors.length) {
      fail(errors.splice(0).join('; '));
    }
    console.log(`ok    notes: ${kind}`);
  } catch (e) {
    failed++;
    errors.length = 0;
    if (pictures) {
      await page.screenshot({ path: `${pictures}/failed-${kind.replaceAll(' ', '-').toLowerCase()}.png` });
    }
    console.log(`FAIL  notes: ${kind}\n      ${String(e.message).split('\n').slice(0, 5).join('\n      ')}`);
    await page.keyboard.press('Escape');
  }
}
await browser.close();
site.close?.();
process.exit(failed ? 1 : 0);
