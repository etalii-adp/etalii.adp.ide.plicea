/* The structure of a .NET C# project in a browser on the program: node test/e2e/net-structure.mjs [name]. On the Atlas
   Platform's Grid Loss Explorer the button Canvas of a project shows its canvas, on which a C# type is dragged from the Toolbox,
   found with its search, linked from an anchor to another element and shown as a design pattern in the Properties, a
   note is added and typed in, and each is one step of Undo; a type its file does not declare any more is in the
   Problems, and a project without a canvas is given one. It needs dist/ (npm run build). */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { parse } from 'yaml';
import { expand, row } from './page.mjs';
import { cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

const PROJECT = '../grid-loss-explorer/src/Atlas.Grid/';
const FILE = PROJECT + 'Atlas.Grid.structure.adp';

const canvas = async (clone, file = FILE) => parse(await readFile(join(clone.folder, file), 'utf8'));
/* a canvas on disk once it is what is asked of it: a change is written a moment after it is made */
async function onDisk(clone, is, what, file) {
  let now;
  for (let tries = 0; tries < 80; tries++) {
    now = await canvas(clone, file).catch(() => undefined);
    if (now && is(now)) {
      return now;
    }
    await new Promise(settled => setTimeout(settled, 100));
  }
  throw new Error(`${what}: ${JSON.stringify(now).slice(0, 2000)}`);
}
/* the row of a project in the Explorer, whose solution has the same name */
const project = (page, name) => page.locator('#tree .row', { has: page.locator(`.nm:text-is("${name}")`) }).last();
async function opened(another, errors, changed, prepared) {
  const program = await startProgram();
  const clone = await cloneOfExample(program.home, 'atlas-platform');
  await changed?.(clone);
  const page = await newPage(await another(), errors);
  await prepared?.(page);
  await inIde(page, program, clone.folder);
  for (const name of ['Applications', 'Grid Loss Explorer', 'Source']) {
    await expand(page, name);
  }
  return { program, clone, page };
}
async function shown(page, name = 'Atlas.Grid') {
  await project(page, name).dblclick();
  await page
    .locator('button', { hasText: /^Canvas$/ })
    .first()
    .click();
}
const element = (page, name) => page.locator('#doc .ns-el', { hasText: name }).first();
const middle = async where => {
  const box = await where.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
async function drag(page, from, to) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
}

const entry = (page, label) => page.locator('#toolbox [data-entry]', { hasText: label }).first();
const search = (page, text) => page.locator('[data-panel="toolbox"] input').fill(text);

await test('a type is dragged from the Toolbox, linked, shown as a pattern, and each is one step of Undo', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await opened(another, errors);
  try {
    const before = await canvas(clone);
    await shown(page);
    await element(page, 'FeederMonitor').waitFor();
    equal(await page.locator('#doc .ns-el').count(), before.elements.length - 1, 'the elements that are no note');
    equal(await page.locator('#doc .ns-arrow').count(), before.relations.length, 'the arrows');
    await element(page, 'IMeter').locator('.ns-members').waitFor();
    equal(
      (await element(page, 'IMeter').locator('.ns-members span').allInnerTexts()).join(' '),
      'Id Last Taken',
      'the members of an interface',
    );
    await page.locator('button.tbtn', { hasText: /^Fit$/ }).click();
    /* the search finds a type of a folder below by a part of its name */
    await search(page, 'planner');
    equal(await page.locator('#toolbox [data-entry]').allInnerTexts(), ['C\nUpgradePlanner'], 'what the search finds');
    const surface = await page.locator('#doc .surf').boundingBox();
    await drag(page, await middle(entry(page, 'UpgradePlanner')), {
      x: surface.x + 120,
      y: surface.y + surface.height - 90,
    });
    const added = await onDisk(
      clone,
      now => now.elements.length === before.elements.length + 1,
      'the type is not added',
    );
    const planner = added.elements.at(-1);
    equal(
      [planner.is, planner.type, planner.form, planner.file],
      ['type', 'Atlas.Grid.Planning.UpgradePlanner', 'class', 'Planning/UpgradePlanner.cs'],
      'the type as the canvas keeps it',
    );
    /* a pattern is found too, and a double click adds it */
    await search(page, 'repository');
    await entry(page, 'Repository').waitFor();
    await page.locator('#toolbox [data-entry="figure:pattern/repository"]').dblclick();
    const both = await onDisk(
      clone,
      now => now.elements.length === before.elements.length + 2,
      'the pattern is not added',
    );
    const repository = both.elements.at(-1);
    equal(
      [repository.is, repository.figure, repository.label],
      ['figure', 'pattern/repository', 'Repository'],
      'the pattern',
    );
    /* the pattern is in the file before the page draws it, and once it is drawn the rest of the canvas moves over */
    await page.locator(`#doc [data-node="${repository.id}"]`).waitFor();
    /* the whole canvas is seen again, and an arrow is drawn from one to the other */
    await page.locator('button.tbtn', { hasText: /^Fit$/ }).click();
    await element(page, 'UpgradePlanner').hover();
    await drag(
      page,
      await middle(page.locator(`#doc [data-anchor="${planner.id}:right"]`)),
      await middle(page.locator(`#doc [data-anchor="${repository.id}:left"]`)),
    );
    const linked = await onDisk(
      clone,
      now => now.relations.length === before.relations.length + 1,
      'the arrow is not drawn',
    );
    const { from, to, fromAnchor, toAnchor } = linked.relations.at(-1);
    equal([from, to, fromAnchor, toAnchor], [planner.id, repository.id, 'right', 'left'], 'the arrow');
    /* the arrow is in the file before the page knows of it, and once it does, it selects the arrow it drew: only then is
       a click on something else the last word */
    await page.locator('#doc .ns-arrow.on').waitFor();
    /* the type is shown as a pattern in the Properties */
    await element(page, 'UpgradePlanner').click();
    await page.locator('[data-panel="properties"]', { hasText: 'Shown as' }).waitFor();
    const shownAs = page.locator('[data-panel="properties"] [aria-label="Shown as"]').first();
    await shownAs.click();
    await page.locator('[data-seek="Shown as"]').fill('strategy');
    await page.locator('[role="option"][data-value="pattern/strategy"]').click();
    await onDisk(
      clone,
      now => now.elements.find(one => one.id === planner.id)?.figure === 'pattern/strategy',
      'the type is not shown as a pattern',
    );
    /* each is one step of Undo */
    for (const [is, what] of [
      [now => !now.elements.find(one => one.id === planner.id)?.figure, 'the visual'],
      [now => now.relations.length === before.relations.length, 'the arrow'],
      [now => now.elements.length === before.elements.length + 1, 'the pattern'],
      [now => now.elements.length === before.elements.length, 'the type'],
    ]) {
      await page.keyboard.press('Control+z');
      await onDisk(clone, is, `Undo does not take ${what} back`);
    }
    equal(await canvas(clone), before, 'the canvas after every Undo');
  } finally {
    await program.stop();
  }
});

await test('a note is typed in on the canvas, and a type its file no longer declares is in the Problems', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await opened(another, errors, async clone => {
    const at = join(clone.folder, PROJECT, 'Monitoring/Alert.cs');
    await writeFile(at, (await readFile(at, 'utf8')).replace('record Alert(', 'record Warning('));
  });
  try {
    const before = await canvas(clone);
    await shown(page);
    await page.locator('#toolbox [data-entry="note"]').dblclick();
    await onDisk(clone, now => now.elements.length === before.elements.length + 1, 'the note is not added');
    /* what was added is selected once it shows, and a double click types in it */
    await page.locator('#doc .note.on').waitFor();
    await page.locator('#doc .note.on').dblclick();
    const field = page.locator('#doc textarea');
    await field.fill('Ask the **grid operators**');
    await page.keyboard.press('Escape');
    await onDisk(clone, now => now.elements.at(-1).text === 'Ask the **grid operators**', 'the note is not typed in');
    await page.locator('#doc .note strong, #doc .note b', { hasText: 'grid operators' }).waitFor();
    if (process.env.LOOK) {
      await page.screenshot({ path: `${process.env.LOOK}-2.png` });
    }
    /* the type that is gone keeps its place, dashed, and the Problems say so */
    await page.locator('#doc .ns-el.km-warning', { hasText: 'Alert' }).first().waitFor();
    await page.locator('[data-tw="problems"]').first().click();
    const problems = page.locator('[data-panel="problems"] .prb', { hasText: 'Monitoring/Alert.cs' });
    await problems.first().waitFor();
    await page.waitForTimeout(1500);
    console.log(await page.locator('[data-panel="problems"] .prb').allInnerTexts());
    equal(await problems.count(), 1, 'the problems of the type that is gone');
    if (process.env.LOOK) {
      await page.screenshot({ path: `${process.env.LOOK}-3.png` });
    }
  } finally {
    await program.stop();
  }
});

await test('a project without a canvas is given one, which starts with how it works', async ({ another, errors }) => {
  const { program, clone, page } = await opened(another, errors, async clone => {
    const at = join(clone.folder, '../grid-loss-explorer/src/Atlas.Grid.Desktop/.adp');
    await writeFile(
      at,
      (await readFile(at, 'utf8')).replace('\nchildren:', '\ntools: [adp/code-dotnet-project-structure]\nchildren:'),
    );
  });
  try {
    await shown(page, 'Atlas.Grid.Desktop');
    if (process.env.LOOK) {
      await page.screenshot({ path: `${process.env.LOOK}-4.png` });
    }
    await page.locator('#doc button', { hasText: 'Create Canvas' }).click();
    await page.locator('#doc .ns-el', { hasText: 'Strategy' }).waitFor();
    await entry(page, 'FeederForm').waitFor();
    await page.waitForTimeout(500);
    if (process.env.LOOK) {
      await page.screenshot({ path: `${process.env.LOOK}-5.png` });
    }
  } finally {
    await program.stop();
  }
});

/* a connection whose answers come late once late.by says how much, each after the one before it */
const slow = late => page =>
  page.routeWebSocket(/.*/, socket => {
    const server = socket.connectToServer();
    let before = Promise.resolve();
    server.onMessage(message => {
      const wait = late.by;
      before = before.then(async () => {
        if (wait) {
          await new Promise(settled => setTimeout(settled, wait));
        }
        socket.send(message);
      });
    });
    socket.onMessage(message => {
      server.send(message);
    });
  });
await test('a note that is added before the canvas has come is added to what is on it', async ({ another, errors }) => {
  const late = { by: 0 };
  const { program, clone, page } = await opened(another, errors, undefined, slow(late));
  try {
    const before = await canvas(clone);
    await project(page, 'Atlas.Grid').dblclick();
    const button = page.locator('button', { hasText: /^Canvas$/ }).first();
    await button.waitFor();
    late.by = 300;
    await button.click();
    await page.locator('#toolbox [data-entry="note"]').dblclick();
    const now = await onDisk(
      clone,
      one => one.elements.at(-1).id !== before.elements.at(-1).id,
      'the note is not added',
    );
    equal(
      now.elements.slice(0, -1).map(one => one.id),
      before.elements.map(one => one.id),
      'the elements that were on the canvas',
    );
    equal(now.relations.length, before.relations.length, 'the arrows that were on the canvas');
  } finally {
    late.by = 0;
    await program.stop();
  }
});

await browser.close();
process.exit(done('.NET C# project structure walks'));
