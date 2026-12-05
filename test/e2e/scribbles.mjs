/* The Scribbles documents of a clone in a browser on the program (spec 100): node test/e2e/scribbles.mjs [name]. A
   document that is added is one new file and one line of its level; a file that was written by hand is drawn as its
   pens and stroke types say, on a surface that zooms and pans and writes nothing; a file its tool cannot read says so
   and is repaired as text. The gestures the showcase makes too are in scribbles-walk.mjs. */
import '../git-settings.mjs';
import { chmod, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { expand, row, typed } from './page.mjs';
import { assert, cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';
import { emptySurface, HAND_LINES, handFile, handWritten, surface, waysOf } from './scribbles-walk.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

/* within how long a change of the file shows in the page */
const SHOWS = 2000;
const LEVEL = 'explore';
const SKETCH = `${LEVEL}/hand-sketch.adp`;
const SKETCH_ID = 'hand000000000000000000000';
const HAND = handFile(SKETCH_ID, 'Hand sketch');

/* a program of its own with a clone of the Smart Charging Strategy example open in the IDE, its level "Explore" in
   sight; before puts files into the clone before the project is opened */
async function charging(another, errors, before) {
  const program = await startProgram();
  const clone = await cloneOfExample(program.home, 'smart-charging-strategy');
  await before?.(clone);
  const page = await newPage(await another(), errors);
  await inIde(page, program, clone.folder);
  await expand(page, 'Smart Charging Strategy');
  await expand(page, 'Explore');
  return { program, clone, page };
}
const text = (clone, path) => readFile(join(clone.folder, path), 'utf8');
const put = (clone, path, content) => writeFile(join(clone.folder, path), content);
const status = clone => clone.git('status', '--porcelain', '--untracked-files=all').split('\n').filter(Boolean);
/* the lines git diff takes away and adds, without what it says of the file */
const changedLines = (clone, path) =>
  clone
    .git('diff', '--', path)
    .split('\n')
    .filter(line => /^[-+]/.test(line) && !/^(---|\+\+\+) /.test(line));
/* waits until a file of the clone is as somebody expects it */
async function onDisk(clone, path, is, within = 1000) {
  const until = Date.now() + within;
  for (;;) {
    const now = await text(clone, path).catch(() => '');
    if (is(now)) return now;
    assert(Date.now() < until, `${path} is not as expected within ${within} ms: ${JSON.stringify(now.slice(-200))}`);
    await new Promise(next => setTimeout(next, 25));
  }
}
const openTool = async (page, name) => {
  await row(page, name).dblclick();
  await page.locator('#tabs .on', { hasText: name }).waitFor();
  await page.locator('#doc .tool').waitFor();
};
const toolbox = async page => {
  if (await page.locator('[data-panel="toolbox"]').isHidden()) await page.locator('[data-tw="toolbox"]').click();
  await page.locator('#toolbox').waitFor();
};
const problems = page => page.locator('[data-panel="problems"] .prb > button');
const countOf = (page, selector) => page.locator(`#doc ${selector}`).count();

await test('added: a Scribbles document that is added from the Toolbox is one new .adp and one line of its level, which git names and nothing else, and it opens as an empty surface at 100% with Text and Diagram as its views', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors);
  try {
    /* the level in the document area, and what can be added to it in the Toolbox */
    await row(page, 'Explore').dblclick();
    await page.locator('#tabs .on', { hasText: 'Explore' }).waitFor();
    await toolbox(page);
    const offered = page.locator('#toolbox [data-entry="kind:scribbles"]');
    await offered.waitFor({ timeout: SHOWS });
    equal((await offered.innerText()).trim(), 'Scribbles', 'what the Toolbox calls the kind');
    await offered.dblclick();
    await row(page, 'New scribbles').waitFor({ timeout: SHOWS });
    const file = `${LEVEL}/new-scribbles.adp`;
    const made = await onDisk(clone, file, now => now.includes('kind:'));
    equal(status(clone), [` M ${LEVEL}/.adp`, `?? ${file}`], 'what git says changed after a document was added');
    const entered = changedLines(clone, `${LEVEL}/.adp`);
    assert(
      entered.length === 1 && /^\+ {2}- \{ id: [0-9a-z]{25}, file: new-scribbles\.adp \}$/.test(entered[0]),
      `A new document changes the .adp of its level by ${JSON.stringify(entered)}.`,
    );
    const id = /id: ([0-9a-z]{25})/.exec(entered[0])[1];
    equal(
      made,
      `id: ${id}\nname: "New scribbles"\nkind: adp/knowledge-scribbles@0.0.1\n`,
      'the file of a new document: what identifies it, and no objects',
    );
    /* a name is given as every element is given one, and is the name of the file */
    await row(page, 'New scribbles').click();
    await page.keyboard.press('F2');
    await typed(page, 'Load curve');
    await page.keyboard.press('Enter');
    await row(page, 'Load curve').waitFor();
    const named = `${LEVEL}/load-curve.adp`;
    await onDisk(clone, named, now => now === made.replace('New scribbles', 'Load curve'));
    equal(status(clone), [` M ${LEVEL}/.adp`, `?? ${named}`], 'what git says changed after the document was named');
    /* it opens with its tool: an empty surface, with no error and no question on the way */
    await openTool(page, 'Load curve');
    await emptySurface(page);
    await waysOf(page);
    equal(await problems(page).count(), 0, 'how many errors a new document is');
    equal(await page.locator('.toast').count(), 0, 'how many messages a new document gives');
    /* Text shows the file as it is */
    await page.locator('[data-dm="text"]').click();
    await page.locator('#doc .code', { hasText: 'kind: adp/knowledge-scribbles@0.0.1' }).waitFor();
    equal(await countOf(page, '#sc-surface'), 0, 'how many surfaces show beside the text');
    await page.locator('[data-dm="diagram"]').click();
    await emptySurface(page);
    equal(await text(clone, named), made.replace('New scribbles', 'Load curve'), 'the file after it was looked at');
  } finally {
    await program.stop();
  }
});

await test('a file written by hand: a stroke of every pen and stroke type, a dot, a turned stroke and a highlighter under everything are drawn as the file says, in a document nobody entered', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors, clone => put(clone, SKETCH, HAND));
  try {
    /* a file nobody entered is an element of its level all the same, after the entered ones */
    await row(page, 'Hand sketch').waitFor({ timeout: SHOWS });
    await openTool(page, 'Hand sketch');
    await waysOf(page);
    await handWritten(page);
    equal(await problems(page).count(), 0, 'how many errors a file written by hand is');
    /* a stroke that is added in a terminal shows, and the strokes that were there are the elements they were */
    await page.locator('#sc-plane [data-el="a000000001"]').evaluate(element => (element.dataset.kept = 'yes'));
    const more =
      '  - { id: n000000001, type: stroke, order: 99, x: 600, y: 340, width: 80, height: 0, colour: green, points: [0, 0, 80, 0] }';
    await put(clone, SKETCH, HAND + more + '\n');
    /* a line that lies flat has a box of no height: it is waited for as an element, and not as one that is seen */
    await page.locator('#sc-plane [data-el="n000000001"]').waitFor({ state: 'attached', timeout: SHOWS });
    equal(
      await page.locator('#sc-plane [data-el="a000000001"]').getAttribute('data-kept'),
      'yes',
      'whether a stroke whose line did not change is the element it was',
    );
    equal(
      await page.locator('#sc').getAttribute('data-objects'),
      String(HAND_LINES.length + 1),
      'how many objects show after one was added in a terminal',
    );
    equal(status(clone), [`?? ${SKETCH}`], 'what git says changed after the document was looked at');
  } finally {
    await program.stop();
  }
});

await test('surface: the document opens with everything in sight, the wheel, the controls, a drag with the left and the middle button and two fingers zoom and move it, and where it was left is kept for the document and is not in its file', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors, clone => put(clone, SKETCH, HAND));
  try {
    await openTool(page, 'Hand sketch');
    const before = await text(clone, `${LEVEL}/.adp`);
    await surface(page, {
      read: () => text(clone, SKETCH),
      leave: async () => {
        await openTool(page, 'Charging options');
        await openTool(page, 'Hand sketch');
      },
      again: async () => {
        await page.waitForTimeout(600);
        await page.reload();
        await page.waitForFunction(() => document.documentElement.classList.contains('drawn'));
        await page.locator('#tabs .on', { hasText: 'Hand sketch' }).waitFor();
        await page.locator('#doc #sc-surface').waitFor();
      },
    });
    equal(await text(clone, `${LEVEL}/.adp`), before, 'the .adp of the level after the surface was zoomed and moved');
    equal(status(clone), [`?? ${SKETCH}`], 'what git says changed after the surface was zoomed and moved');
  } finally {
    await program.stop();
  }
});

await test('read-only: a document whose file is read-only on disk shows, zooms and pans', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors, async clone => {
    await put(clone, SKETCH, HAND);
    await chmod(join(clone.folder, SKETCH), 0o444);
  });
  try {
    await openTool(page, 'Hand sketch');
    await handWritten(page);
    equal(await problems(page).count(), 0, 'how many errors a read-only document is');
    await surface(page, { read: () => text(clone, SKETCH) });
  } finally {
    await chmod(join(clone.folder, SKETCH), 0o644);
    await program.stop();
  }
});

await test('cannot be read: a file cut short, with an unknown key and with two lines for one object is each a row in the Problems within two seconds, draws nothing, and is repaired as text; a file with a shape says that Scribbles does not draw it yet', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors, async clone => {
    /* the document is entered in its level, as one that was added is */
    await put(clone, SKETCH, HAND);
    const level = await text(clone, `${LEVEL}/.adp`);
    assert(level.includes('\ncanvas:\n'), 'The level of the example has no canvas to enter a document before.');
    await put(
      clone,
      `${LEVEL}/.adp`,
      level.replace('\ncanvas:\n', `\n  - { id: ${SKETCH_ID}, file: hand-sketch.adp }\ncanvas:\n`),
    );
    clone.git('add', '--all');
    clone.git('commit', '--quiet', '-m', 'A sketch');
  });
  try {
    await openTool(page, 'Hand sketch');
    await handWritten(page);
    await page.locator('[data-tw="problems"]').first().click();
    const first = HAND_LINES[0];
    for (const [what, broken, says] of [
      ['cut short', HAND.slice(0, HAND.indexOf('points: [') + 30), `${SKETCH} cannot be read. It is not YAML`],
      [
        'with an unknown key',
        HAND + 'zoom: 2\n',
        `${SKETCH} cannot be read. The file has the key "zoom", which its form does not know.`,
      ],
      [
        'with two lines for one object',
        HAND + first.replace('x: 20', 'x: 25') + '\n',
        `${SKETCH} cannot be read. The object "a000000001" is there twice, on lines 5 and ${HAND_LINES.length + 5}; take one of them out.`,
      ],
      [
        'with a shape',
        HAND +
          '  - { id: k3x9p2aq7m, type: shape, order: 200, x: 80, y: 60, width: 160, height: 80, primitive: basic/rounded-rectangle }\n',
        `${SKETCH} cannot be read by its tool. It is not what its tool reads: the object "k3x9p2aq7m" is a shape, which Scribbles does not draw yet.`,
      ],
    ]) {
      assert(broken !== HAND, `The file that is ${what} is the file as it was.`);
      await put(clone, SKETCH, broken);
      const line = problems(page).filter({ hasText: says });
      await line.waitFor({ timeout: SHOWS }).catch(async () => {
        throw new Error(
          `No row in the Problems for a document ${what} within ${SHOWS} ms: ${await problems(page).allInnerTexts()}`,
        );
      });
      /* nothing is drawn from a part of the file */
      await page.locator('#doc #sc-surface').waitFor({ state: 'detached', timeout: SHOWS });
      /* the Problems open the file as text, where it is put right */
      await line.locator('.btn.act', { hasText: 'Open as Text' }).click();
      await page.locator('#doc .code.editing').waitFor();
      equal(await countOf(page, '#sc-surface'), 0, `how many surfaces show for a file ${what}`);
      await page.locator('#doc .code.editing').click();
      await page.keyboard.press('Control+a');
      await page.keyboard.insertText(HAND);
      await onDisk(clone, SKETCH, now => now === HAND, 3000);
      await line.waitFor({ state: 'detached', timeout: 3000 });
      equal(status(clone), [], `what git says changed once the file that was ${what} is as it was`);
      /* and it is a drawing again */
      await openTool(page, 'Hand sketch');
      await page.locator('[data-dm="diagram"]').click();
      await page.locator('#doc #sc-surface').waitFor({ timeout: SHOWS });
      equal(
        await page.locator('#sc').getAttribute('data-objects'),
        String(HAND_LINES.length),
        `how many objects show once the file that was ${what} is repaired`,
      );
    }
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of the Scribbles documents of a clone in a browser'));
