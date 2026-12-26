/* The Scribbles documents of a clone in a browser on the program (spec 100): node test/e2e/scribbles.mjs [name]. A
   document that is added is one new file and one line of its level; a file that was written by hand is drawn as its
   pens and stroke types say, on a surface that zooms and pans and writes nothing; a file its tool cannot read says so
   and is repaired as text. The gestures the online version makes too are in scribbles-walk.mjs. */
import '../git-settings.mjs';
import { chmod, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { expand, row, typed } from './page.mjs';
import { assert, cloneOfExample, equal, inIde, newPage, onPage, open, runner, startProgram } from './program.mjs';
import {
  chooseWay,
  drag,
  drawnOnce,
  draws,
  emptySurface,
  HAND_LINES,
  handFile,
  handWritten,
  offersNothing,
  shows,
  surface,
  unfinished,
  ways,
  waysOf,
} from './scribbles-walk.mjs';
import { erases } from './scribbles-erasers-walk.mjs';
import { connects } from './scribbles-lines-walk.mjs';
import { selects, selectsOnly } from './scribbles-select-walk.mjs';
import { collaborates } from './scribbles-collaborate-walk.mjs';
import { shapes, shapesOnly } from './scribbles-shapes-walk.mjs';
import { writes } from './scribbles-texts-walk.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

/* within how long a change of the file shows in the page */
const SHOWS = 2000;
const LEVEL = 'explore';
const SKETCH = `${LEVEL}/hand-sketch.adp`;
const SKETCH_ID = 'hand000000000000000000000';
const HAND = handFile(SKETCH_ID, 'Hand sketch');
/* a document nothing was drawn in yet, as the program writes one that is added */
const EMPTY = `${LEVEL}/load-curve.adp`;
const BLANK = 'id: load000000000000000000000\nname: "Load curve"\nkind: adp/knowledge-scribbles@0.0.1\n';
const objectLines = now => now.split('\n').filter(line => line.startsWith('  - { id: '));
/* a second document nothing was drawn in, for what is copied from the first */
const OTHER = `${LEVEL}/sketch-pad.adp`;
const OTHER_BLANK = 'id: pad0000000000000000000000\nname: "Sketch pad"\nkind: adp/knowledge-scribbles@0.0.1\n';
/* The large drawing of the measurements (src/tools/adp-users/knowledge-scribbles/0.0.1/tests/large-drawing.ts; SC-005) as its file holds it: five thousand
   strokes with two hundred thousand points between them, the same in every run. */
const LARGE = `${LEVEL}/large.adp`;
const STROKES = 5000;
function largeFile() {
  const tenth = value => Math.round(value * 10) / 10;
  let seed = 1;
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const lines = [];
  for (let at = 1; at <= STROKES; at++) {
    const [width, height] = [tenth(40 + next() * 400), tenth(20 + next() * 200)];
    const points = Array.from({ length: 40 }, (_, index) => [
      index === 39 ? width : tenth(next() * width),
      index === 39 ? height : tenth(next() * height),
    ]).flat();
    const [x, y] = [tenth(next() * 20000), tenth(next() * 20000)];
    const look = at % 5 ? '' : 'pen: marker, colour: yellow, ';
    lines.push(
      `  - { id: s${String(at).padStart(9, '0')}, type: stroke, order: ${at}, x: ${x}, y: ${y}, width: ${width}, height: ${height}, ${look}points: [${points.join(', ')}] }`,
    );
  }
  return `id: 5v0e2a6k1m9q3s7u4w8y0b2d4\nname: "Large"\nkind: adp/knowledge-scribbles@0.0.1\nobjects:\n${lines.join('\n')}\n`;
}

/* a program of its own with a clone of the Smart Charging Strategy example open in the IDE, its level "Explore" in
   sight; before puts files into the clone before the project is opened */
async function charging(another, errors, before, person = {}) {
  const program = await startProgram();
  const clone = await cloneOfExample(program.home, 'smart-charging-strategy');
  await before?.(clone);
  const page = await newPage(await another(), errors);
  await inIde(page, program, clone.folder, person);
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
    if (is(now)) {
      return now;
    }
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
  if (await page.locator('[data-panel="toolbox"]').isHidden()) {
    await page.locator('[data-tw="toolbox"]').click();
  }
  await page.locator('#toolbox').waitFor();
};
const problems = page => page.locator('[data-panel="problems"] .prb > button');
/* watches the frames of the page from now on; what it gives says the longest time between two of them since it was
   asked last */
async function frames(page) {
  await page.evaluate(() => {
    const gaps = (window.gaps = { longest: 0, last: performance.now() });
    const frame = now => {
      gaps.longest = Math.max(gaps.longest, now - gaps.last);
      gaps.last = now;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  return () =>
    page.evaluate(() => {
      const was = window.gaps.longest;
      window.gaps.longest = 0;
      return was;
    });
}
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

await test('surface: the document opens with everything in sight, the wheel, the controls, a drag with the left and the right button and two fingers zoom and move it, and where it was left is kept for the document and is not in its file', async ({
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
    /* nothing that changes it is offered, and the Toolbox says why */
    await offersNothing(page, 'Read-only on disk');
    /* what it holds is selected and copied, and nothing more */
    await selectsOnly(page, { read: () => text(clone, SKETCH) });
    /* the Toolbox shows the primitives, and adds none */
    await shapesOnly(page);
    equal(await text(clone, SKETCH), HAND, 'the file of a read-only document after a drag and a click with a pen');
  } finally {
    await chmod(join(clone.folder, SKETCH), 0o644);
    await program.stop();
  }
});

await test('cannot be read: a file cut short, with an unknown key and with two lines for one object is each a row in the Problems within two seconds, draws nothing, and is repaired as text; and a file with a shape of a primitive nobody has names the primitive', async ({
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
        'with a shape of a primitive nobody has',
        HAND +
          '  - { id: k3x9p2aq7m, type: shape, order: 200, x: 80, y: 60, width: 160, height: 80, primitive: basic/blob }\n',
        `${SKETCH} cannot be read by its tool. It is not what its tool reads: the object "k3x9p2aq7m" is a shape of the primitive "basic/blob", which Scribbles does not have.`,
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

await test('ways: the Toolbox offers Select and the five pens, of which the one that is chosen is marked and shown by the pointer; a way is chosen by a click, Enter and its key, is not dragged and adds nothing; the Properties show what the chosen pen draws with', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors, clone => put(clone, EMPTY, BLANK));
  try {
    await openTool(page, 'Load curve');
    await emptySurface(page);
    await ways(page, 'Load curve');
    /* which way is chosen, and what a pen draws with, is in no file */
    equal(await text(clone, EMPTY), BLANK, 'the file of the document after ways were chosen');
    equal(status(clone), [`?? ${EMPTY}`], 'what git says changed after ways were chosen');
    /* a level offers what it offered, and its own ways to work, Select and Relation: the way chosen in Scribbles stays
       there */
    await row(page, 'Explore').dblclick();
    await page.locator('#tabs .on', { hasText: 'Explore' }).waitFor();
    await toolbox(page);
    await page.locator('#toolbox [data-entry="kind:scribbles"]').waitFor();
    equal(
      await page.locator('#toolbox [data-way]').evaluateAll(list => list.map(way => way.dataset.way).join()),
      'select,relation',
      'the ways to work the Toolbox of a level names',
    );
    equal(await page.locator('#toolbox [data-way="select"].on').count(), 1, 'how many ways of a level are chosen');
  } finally {
    await program.stop();
  }
});

await test('first stroke: a new person adds Scribbles from the Toolbox, opens it and drags: three actions, after which the stroke is one line of the new file within a second, with no error, question or setting on the way', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors);
  try {
    await row(page, 'Explore').dblclick();
    await page.locator('#tabs .on', { hasText: 'Explore' }).waitFor();
    await toolbox(page);
    let actions = 0;
    /* one: the Toolbox adds it */
    await page.locator('#toolbox [data-entry="kind:scribbles"]').dblclick();
    actions++;
    await row(page, 'New scribbles').waitFor({ timeout: SHOWS });
    /* two: it is opened */
    await row(page, 'New scribbles').dblclick();
    actions++;
    await page.locator('#doc #sc-surface').waitFor();
    /* three: a drag draws */
    const once = await drawnOnce(page);
    await drag(page, [
      [120, 120],
      [200, 180],
      [300, 130],
    ]);
    actions++;
    equal(actions, 3, 'how many actions a first stroke takes');
    const file = `${LEVEL}/new-scribbles.adp`;
    const now = await onDisk(clone, file, now => objectLines(now).length === 1);
    assert(
      /^id: [0-9a-z]{25}\nname: "New scribbles"\nkind: adp\/knowledge-scribbles@0\.0\.1\nobjects:\n {2}- \{ id: [0-9a-z]{25}, type: stroke, order: 1, x: [\d.]+, y: [\d.]+, width: [\d.]+, height: [\d.]+, points: \[[\d., ]+\] \}\n$/.test(
        now,
      ),
      `The file after a first stroke is: ${now}`,
    );
    await page.locator('#sc[data-objects="1"][data-waiting="0"]').waitFor();
    await once('a first stroke');
    equal(await problems(page).count(), 0, 'how many errors a first stroke is');
    equal(await page.locator('.toast').count(), 0, 'how many messages a first stroke gives');
    equal(await page.locator('.dlg, dialog[open]').count(), 0, 'how many questions a first stroke asks');
    equal(status(clone), [` M ${LEVEL}/.adp`, `?? ${file}`], 'what git says changed after a first stroke');
  } finally {
    await program.stop();
  }
});

await test('draw: a stroke with each pen type, each stroke type, three sizes, a colour of the palette and one by its value is one added line each within a second; a dot, Space, Escape, a zoom and fingers; a look changed afterwards changes that line alone; Undo takes each back until the clone is as it was; and the program started again shows what was drawn', async ({
  another,
  errors,
}) => {
  /* the person stays signed in, so that a window that is opened after the restart is theirs */
  const begun = await charging(another, errors, clone => put(clone, EMPTY, BLANK), { keep: true });
  const { clone, page } = begun;
  let { program } = begun;
  try {
    await openTool(page, 'Load curve');
    await draws(page, { read: () => text(clone, EMPTY) });
    equal(await text(clone, EMPTY), BLANK, 'the file after everything was taken back');
    equal(status(clone), [`?? ${EMPTY}`], 'what git names after drawing: the file of the document alone');
    equal(await problems(page).count(), 0, 'how many errors drawing is');
    /* two strokes, the second with the tab left the moment the pointer was let go: neither is lost */
    await chooseWay(page, 'marker');
    await drag(page, [
      [100, 100],
      [220, 160],
    ]);
    await chooseWay(page, 'brush');
    await drag(page, [
      [100, 220],
      [180, 260],
      [260, 220],
    ]);
    await row(page, 'Charging options').dblclick();
    const drawn = await onDisk(clone, EMPTY, now => objectLines(now).length === 2);
    assert(
      /, pen: marker, /.test(objectLines(drawn)[0]) && /, pen: brush, .*widths: \[/.test(objectLines(drawn)[1]),
      drawn,
    );
    /* the program is stopped and started again: a page that is opened then shows what was drawn */
    const { home, port } = program;
    await program.stop();
    await page.locator('#status', { hasText: 'Storage offline' }).waitFor({ timeout: 15000 });
    program = await startProgram({ home, args: ['--port', String(port)] });
    const second = await page.context().newPage();
    await open(second, program, 'projects/');
    await onPage(second, 'projects');
    await second.locator('.pj-row').first().dblclick();
    await onPage(second, 'ide');
    await expand(second, 'Smart Charging Strategy');
    await expand(second, 'Explore');
    await openTool(second, 'Load curve');
    /* the program that was just started reads the drawing for the first time, which takes longer on a busy computer */
    await second.locator('#sc[data-objects="2"]').waitFor({ timeout: 10_000 });
    equal(
      await second.locator('#sc-plane > [data-el]').evaluateAll(list => list.map(element => element.dataset.pen)),
      ['marker', 'brush'],
      'the pens of the strokes that show after a restart',
    );
    equal(await text(clone, EMPTY), drawn, 'the file after a restart');
  } finally {
    await program.stop();
  }
});

await test("select: one object and several are selected, moved, scaled, turned, given another colour, copied, pasted here and into another document, cut, duplicated, ordered and deleted, each a change of the lines of the file it is of and taken back; and the order is the file's, so it is as it was left after the program is started again", async ({
  another,
  errors,
}) => {
  /* the person stays signed in, so that the window is theirs after the restart */
  const begun = await charging(
    another,
    errors,
    async clone => {
      await put(clone, EMPTY, BLANK);
      await put(clone, OTHER, OTHER_BLANK);
    },
    { keep: true },
  );
  const { clone, page } = begun;
  let { program } = begun;
  try {
    await openTool(page, 'Load curve');
    const level = await text(clone, `${LEVEL}/.adp`);
    let left = '';
    await selects(page, {
      read: () => text(clone, EMPTY),
      another: async () => {
        await openTool(page, 'Sketch pad');
        await page.locator('#doc #sc-surface').waitFor();
      },
      back: async () => {
        /* what was pasted into the other document and taken back left its file as it was */
        await onDisk(clone, OTHER, now => now === OTHER_BLANK);
        await openTool(page, 'Load curve');
        await page.locator('#doc #sc-surface').waitFor();
      },
      again: async () => {
        /* the program is stopped and started again, and the project and the document are opened anew */
        left = await text(clone, EMPTY);
        const { home, port } = program;
        await program.stop();
        await page.locator('#status', { hasText: 'Storage offline' }).waitFor({ timeout: 15000 });
        program = await startProgram({ home, args: ['--port', String(port)] });
        await open(page, program, 'projects/');
        await onPage(page, 'projects');
        await page.locator('.pj-row').first().dblclick();
        await onPage(page, 'ide');
        await expand(page, 'Smart Charging Strategy');
        await expand(page, 'Explore');
        await openTool(page, 'Load curve');
        await page.locator('#doc #sc-surface').waitFor();
      },
    });
    equal(await text(clone, EMPTY), left, 'the file after a restart');
    equal(objectLines(left).length, 4, 'how many objects the file holds in the end');
    equal(await text(clone, `${LEVEL}/.adp`), level, 'the .adp of the level after selecting, copying and ordering');
    equal(
      status(clone),
      [`?? ${EMPTY}`, `?? ${OTHER}`],
      'what git names after selecting, copying and ordering: the files of the two documents alone',
    );
    equal(await problems(page).count(), 0, 'how many errors selecting, copying and ordering is');
  } finally {
    await program.stop();
  }
});

await test('primitive: the Toolbox offers the primitives group by group and its search finds one by its name; a primitive of every group that is dragged to where it is let go is one added line of the file, and so is one added by a double click; a fill, no fill, another line colour, size and stroke type, a move, a scaling and a turn change that line alone, and each is taken back; a shape that is written into the file by hand shows within two seconds', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors, clone => put(clone, EMPTY, BLANK));
  try {
    await openTool(page, 'Load curve');
    await shapes(page, { read: () => text(clone, EMPTY) });
    equal(status(clone), [`?? ${EMPTY}`], 'what git names after primitives were added: the file of the document alone');
    equal(await problems(page).count(), 0, 'how many errors adding primitives is');
    /* a shape somebody writes into the file is drawn as the file says: its primitive, its box, its fill and its line */
    const before = await text(clone, EMPTY);
    await put(
      clone,
      EMPTY,
      before +
        '  - { id: k3x9p2aq7m, type: shape, order: 900, x: 300, y: 300, width: 100, height: 50, rotation: 30, primitive: flowchart/terminator, fill: teal, size: 4, dash: dotted, colour: purple }\n',
    );
    const written = page.locator('#sc-plane [data-el="k3x9p2aq7m"]');
    await written.waitFor({ timeout: SHOWS });
    equal(
      await written.evaluate(shape => ({
        type: shape.dataset.type,
        primitive: shape.dataset.primitive,
        placed: shape.getAttribute('transform'),
        colour: shape.getAttribute('stroke'),
        size: shape.getAttribute('stroke-width'),
        dash: shape.dataset.dash,
        forms: [...shape.children].map(form => [form.tagName, form.getAttribute('fill'), form.getAttribute('rx')]),
      })),
      {
        type: 'shape',
        primitive: 'flowchart/terminator',
        placed: 'translate(300 300) rotate(30 50 25)',
        colour: 'var(--purple)',
        size: '4',
        dash: 'dotted',
        forms: [['rect', 'var(--teal)', '25']],
      },
      'a shape that was written into the file by hand, as it is drawn',
    );
    equal(await problems(page).count(), 0, 'how many errors a shape written by hand is');
  } finally {
    await program.stop();
  }
});

await test('line: a line that is drawn between two shapes is one added line of the file, which names the shape and the anchor point of each end; its look, its route, an end that is dragged and the bend of a curve change that line alone; a shape that is moved, turned or scaled changes its own line alone, and its lines follow it; a shape that is deleted leaves its line with a loose end; and a line that somebody writes into the file shows within two seconds, on its shape where that is now', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors, clone => put(clone, EMPTY, BLANK));
  try {
    await openTool(page, 'Load curve');
    await connects(page, { read: () => text(clone, EMPTY) });
    equal(status(clone), [`?? ${EMPTY}`], 'what git names after lines were drawn: the file of the document alone');
    equal(await problems(page).count(), 0, 'how many errors drawing lines is');
    /* a line somebody writes into the file is drawn as the file says, and from where its shape is now: the place the
       file says for an end that is on a shape is where it was when the line was last written */
    const before = await text(clone, EMPTY);
    const [, shape] = /\n {2}- \{ id: ([0-9a-z]{25}), type: shape, order: 1, x: 30, y: 30, /.exec(before) ?? [];
    equal(typeof shape, 'string', 'that the first shape of the file is where the walk left it');
    await put(
      clone,
      EMPTY,
      before +
        `  - { id: k3x9p2aq7m, type: line, order: 900, route: rounded, from: { object: ${shape}, anchor: left, x: 1, y: 2 }, to: { x: 20, y: 380 }, begin: bar, end: open-arrow, size: 3, dash: dash-dot, colour: purple }\n`,
    );
    const written = page.locator('#sc-plane [data-el="k3x9p2aq7m"]');
    await written.waitFor({ timeout: SHOWS });
    equal(
      await written.evaluate(line => ({
        type: line.dataset.type,
        route: line.dataset.route,
        begin: line.dataset.begin,
        end: line.dataset.end,
        dash: line.dataset.dash,
        colour: line.getAttribute('stroke'),
        size: line.getAttribute('stroke-width'),
        parts: [...line.children].map(part => [part.dataset.part, part.getAttribute('transform')?.split(' rotate')[0]]),
      })),
      {
        type: 'line',
        route: 'rounded',
        begin: 'bar',
        end: 'open-arrow',
        dash: 'dash-dot',
        colour: 'var(--purple)',
        size: '3',
        parts: [
          ['route', undefined],
          ['begin', 'translate(30 70)'],
          ['end', 'translate(20 380)'],
        ],
      },
      'a line that was written into the file by hand, as it is drawn',
    );
    equal(await problems(page).count(), 0, 'how many errors a line written by hand is');
  } finally {
    await program.stop();
  }
});

await test('eraser: a stroke that the stroke eraser takes is its line of the file gone, and no other line is another one; a stroke that the area eraser cuts is its own line changed, and each further part of it is one line added at the end; a shape and a line stay as they are; and a drag that is given up or took nothing leaves the file as it was', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors, clone => put(clone, EMPTY, BLANK));
  try {
    await openTool(page, 'Load curve');
    await erases(page, { read: () => text(clone, EMPTY) });
    equal(status(clone), [`?? ${EMPTY}`], 'what git names after strokes were erased: the file of the document alone');
    equal(await problems(page).count(), 0, 'how many errors erasing is');
    /* what the file holds is what the page would read again: every part of a stroke is a stroke of the file */
    const kinds = objectLines(await text(clone, EMPTY)).map(line => / type: ([a-z]+), /.exec(line)?.[1]);
    equal(
      kinds,
      ['stroke', 'stroke', 'stroke', 'stroke', 'shape', 'line', 'stroke', 'stroke', 'stroke'],
      'the types of the objects of the file after the walk, in the order of its lines',
    );
  } finally {
    await program.stop();
  }
});

await test('text: a label and a memo that are typed are one added line of the file each once they are left, and nothing is written while they are typed; a look chosen afterwards, a text typed into again and the text of a shape and of a line change that line alone; a label has no size in its file; and a label and a memo that somebody writes into the file show within two seconds, and the file stays as it was written', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors, clone => put(clone, EMPTY, BLANK));
  try {
    await openTool(page, 'Load curve');
    await writes(page, { read: () => text(clone, EMPTY) });
    equal(status(clone), [`?? ${EMPTY}`], 'what git names after texts were typed: the file of the document alone');
    equal(await problems(page).count(), 0, 'how many errors typing texts is');
    const before = await text(clone, EMPTY);
    const lines = objectLines(before);
    equal(
      lines.map(line => / type: ([a-z]+), /.exec(line)?.[1]),
      ['text', 'text', 'text', 'shape', 'line'],
      'the types of the objects of the file after the walk, in the order of its lines',
    );
    /* a label is as large as what it says where it is read: its file says no size, and a memo's says its box */
    const sizes = lines
      .filter(line => line.includes(' type: text, '))
      .map(line => / width: [0-9.]+, height: /.test(line));
    equal(sizes, [false, true, true], 'which texts of the file say a size: the two memos, and the label not');
    /* a label and a memo somebody writes into the file are drawn as the file says, which stays as it was written */
    const byHand =
      before +
      '  - { id: k3x9p2aq7m, type: text, order: 900, x: 40, y: 320, text: "every 15 minutes", font: mono, weight: bold, colour: purple }\n' +
      '  - { id: m7qa2p9x3k, type: text, order: 901, x: 60, y: 150, width: 120, height: 60, rotation: 10, form: memo, fill: none, text: "ask\\nthe grid", align: centre }\n';
    await put(clone, EMPTY, byHand);
    const label = page.locator('#sc-plane [data-el="k3x9p2aq7m"]');
    await label.waitFor({ timeout: SHOWS });
    const drawn = text =>
      text.evaluate(drawing => {
        const words = drawing.querySelector('.sc-text');
        const holder = drawing.querySelector('foreignObject');
        return {
          type: drawing.dataset.type,
          form: drawing.dataset.form,
          says: words.textContent,
          font: words.dataset.font,
          align: words.dataset.align,
          weight: getComputedStyle(words).fontWeight,
          wraps: words.classList.contains('wraps'),
          box: [Number(holder.getAttribute('width')) > 1, Number(holder.getAttribute('height')) > 1],
          at: drawing.getAttribute('transform').split(' rotate')[0],
        };
      });
    equal(
      await drawn(label),
      {
        type: 'text',
        form: 'label',
        says: 'every 15 minutes',
        font: 'mono',
        align: 'left',
        weight: '700',
        wraps: false,
        box: [true, true],
        at: 'translate(40 320)',
      },
      'a label that was written into the file by hand, as it is drawn',
    );
    equal(
      await drawn(page.locator('#sc-plane [data-el="m7qa2p9x3k"]')),
      {
        type: 'text',
        form: 'memo',
        says: 'ask\nthe grid',
        font: 'sans',
        align: 'centre',
        weight: '400',
        wraps: true,
        box: [true, true],
        at: 'translate(60 150)',
      },
      'a memo that was written into the file by hand, as it is drawn',
    );
    equal(await page.locator('#sc').getAttribute('data-objects'), '7', 'how many objects show with the two texts');
    /* reading them measured the label, and wrote nothing: a second later the file is what was written */
    await page.waitForTimeout(1200);
    equal(await text(clone, EMPTY), byHand, 'the file a second after two texts were written into it by hand');
    equal(await problems(page).count(), 0, 'how many errors texts written by hand are');
  } finally {
    await program.stop();
  }
});

await test('read-only text: the texts of a document whose file is read-only on disk are drawn, and with Select chosen a double click and Enter type into none of them', async ({
  another,
  errors,
}) => {
  const WRITTEN =
    OTHER_BLANK +
    'objects:\n' +
    '  - { id: k3x9p2aq7m, type: text, order: 1, x: 40, y: 40, text: "every 15 minutes", textSize: 24 }\n' +
    '  - { id: m7qa2p9x3k, type: text, order: 2, x: 40, y: 120, width: 160, height: 80, form: memo, fill: yellow, text: "ask the grid" }\n' +
    '  - { id: s4wd8n1c6v, type: shape, order: 3, x: 260, y: 40, width: 160, height: 80, primitive: basic/rectangle, fill: blue, text: "meter" }\n';
  const { program, clone, page } = await charging(another, errors, async clone => {
    await put(clone, EMPTY, BLANK);
    await put(clone, OTHER, WRITTEN);
    await chmod(join(clone.folder, OTHER), 0o444);
  });
  try {
    /* Select is chosen where a way can be chosen, and is what the window has chosen for the next document too */
    await openTool(page, 'Load curve');
    await chooseWay(page, 'select');
    await openTool(page, 'Sketch pad');
    const sc = page.locator('#doc #sc');
    await page.locator('#sc-plane [data-el="s4wd8n1c6v"]').waitFor({ timeout: SHOWS });
    equal(await sc.getAttribute('data-objects'), '3', 'how many objects of a read-only document show');
    equal(await sc.getAttribute('data-way'), 'select', 'the way the window has chosen');
    equal(await problems(page).count(), 0, 'how many errors a read-only document with texts is');
    equal(
      await page.locator('#sc-plane [data-el] .sc-text').allTextContents(),
      ['every 15 minutes', 'ask the grid', 'meter'],
      'what the texts of a read-only document say',
    );
    const typedIn = async () =>
      (await sc.getAttribute('data-typing')) !== null || (await page.locator('#doc .sc-text.typed').count()) > 0;
    for (const id of ['k3x9p2aq7m', 'm7qa2p9x3k', 's4wd8n1c6v']) {
      const box = await page.locator(`#sc-plane [data-el="${id}"]`).boundingBox();
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      await page.mouse.dblclick(x, y);
      await page.waitForTimeout(250);
      assert(!(await typedIn()), `A double click types into the object ${id} of a document that cannot be changed.`);
      /* it is selected by the click, and Enter types into it as little */
      equal(
        await page.locator('#doc .sc-marked').getAttribute('data-marks'),
        id,
        'what a click on a read-only document selects',
      );
      await page.keyboard.press('Enter');
      await page.waitForTimeout(250);
      assert(!(await typedIn()), `Enter types into the object ${id} of a document that cannot be changed.`);
    }
    equal(await text(clone, OTHER), WRITTEN, 'the file of a read-only document after double clicks and Enter');
  } finally {
    await chmod(join(clone.folder, OTHER), 0o644);
    await program.stop();
  }
});

await test('unfinished: a stroke that is being drawn when the window loses the focus, or when the document is left for its text, is one line of the file within a second', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors, clone => put(clone, EMPTY, BLANK));
  try {
    await openTool(page, 'Load curve');
    await unfinished(page, { read: () => text(clone, EMPTY) });
    equal(objectLines(await text(clone, EMPTY)).length, 2, 'how many strokes the file holds');
    equal(
      status(clone),
      [`?? ${EMPTY}`],
      'what git names after strokes that were left: the file of the document alone',
    );
    equal(await problems(page).count(), 0, 'how many errors a stroke that was left is');
  } finally {
    await program.stop();
  }
});

await test('collaborate: the context menu of the canvas offers "Collaborate" on the empty canvas and on a selection, the panel starts a collaboration in two actions and gives a link to the shared view, the tab and the canvas show that the document is shared, and a stop ends it; the file holds what was drawn (spec 102)', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors, clone => put(clone, EMPTY, BLANK));
  try {
    await openTool(page, 'Load curve');
    await collaborates(page);
    await shows('how many strokes the file holds', async () => objectLines(await text(clone, EMPTY)).length, 2);
  } finally {
    await program.stop();
  }
});

await test('two windows: a stroke that is drawn in one window shows in the other within two seconds, and each window draws on what the other drew', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await charging(another, errors, clone => put(clone, EMPTY, BLANK), { keep: true });
  try {
    await openTool(page, 'Load curve');
    const other = await page.context().newPage();
    await open(other, program, 'projects/');
    await onPage(other, 'projects');
    await other.locator('.pj-row').first().dblclick();
    await onPage(other, 'ide');
    await expand(other, 'Smart Charging Strategy');
    await expand(other, 'Explore');
    await openTool(other, 'Load curve');
    await drag(page, [
      [100, 100],
      [240, 150],
    ]);
    await other.locator('#sc[data-objects="1"]').waitFor({ timeout: SHOWS });
    await drag(other, [
      [100, 200],
      [240, 250],
    ]);
    await page.locator('#sc[data-objects="2"]').waitFor({ timeout: SHOWS });
    await drag(page, [
      [100, 300],
      [240, 350],
    ]);
    await other.locator('#sc[data-objects="3"]').waitFor({ timeout: SHOWS });
    const now = await onDisk(clone, EMPTY, now => objectLines(now).length === 3);
    equal(
      objectLines(now).map(line => /order: (-?\d+)/.exec(line)[1]),
      ['1', '2', '3'],
      'the order of the strokes two windows drew in turn',
    );
    equal(await page.locator('.toast').count(), 0, 'how many messages the first window gives');
    equal(await other.locator('.toast').count(), 0, 'how many messages the second window gives');
  } finally {
    await program.stop();
  }
});

await test('large: on a drawing of five thousand strokes a stroke follows the pointer, the page goes on answering while it is drawn, and the stroke is one added line of the file within a second', async ({
  another,
  errors,
}) => {
  /* how long the page may take to show a place the pointer came to, how long it may go without drawing a frame while
     a stroke is drawn, and within how long the file holds the stroke: the last is FR-038, the others are set from what
     was measured, with room for a slower machine */
  const [FOLLOWS, ANSWERS, WRITTEN] = [250, 400, 1000];
  const large = largeFile();
  const { program, clone, page } = await charging(another, errors, clone => {
    /* the drawing is of the clone as it was committed: what git says afterwards is the stroke alone */
    return put(clone, LARGE, large).then(() => {
      clone.git('add', '--all');
      clone.git('commit', '--quiet', '-m', 'A large drawing');
    });
  });
  try {
    const opened = Date.now();
    await openTool(page, 'Large');
    await page.locator(`#sc[data-objects="${STROKES}"]`).waitFor({ timeout: 30000 });
    const opening = Date.now() - opened;
    equal(await page.locator('#sc').getAttribute('data-way'), 'pen', 'the way the large drawing opens with');
    const longest = await frames(page);
    const room = await page.locator('#sc-surface').boundingBox();
    const places = Array.from({ length: 60 }, (_, at) => [room.x + 120 + at * 8, room.y + 200 + 60 * Math.sin(at / 5)]);
    await page.mouse.move(...places[0]);
    await page.mouse.down();
    await longest();
    /* the line that is being drawn is longer with every place the pointer comes to, a frame or so after it came */
    let [slowest, before] = [0, ''];
    for (const place of places.slice(1)) {
      const moved = Date.now();
      await page.mouse.move(...place);
      const line = await page
        .waitForFunction(
          was =>
            document.querySelector('#sc-live')?.getAttribute('d') !== was &&
            document.querySelector('#sc-live')?.getAttribute('d'),
          before,
          { timeout: 5000, polling: 'raf' },
        )
        .then(found => found.jsonValue());
      slowest = Math.max(slowest, Date.now() - moved);
      assert(line.length > before.length, 'The line that is drawn is no longer after the pointer moved.');
      before = line;
    }
    const drawing = await longest();
    /* let go: the file holds the stroke as one added line, and nothing else of the clone changed */
    const letGo = Date.now();
    await page.mouse.up();
    const now = await onDisk(clone, LARGE, now => now.length > large.length, WRITTEN + 1000);
    const writing = Date.now() - letGo;
    await page.locator(`#sc[data-objects="${STROKES + 1}"][data-waiting="0"]`).waitFor({ timeout: 10000 });
    const shown = Date.now() - letGo;
    const settling = await longest();
    console.log(
      `      a drawing of ${Math.round(large.length / 1024)} kB: opened in ${opening} ms; a place of the pointer shows within ${slowest} ms, and the longest frame while drawing is ${Math.round(drawing)} ms; the stroke is in the file ${writing} ms after it was let go and in the document after ${shown} ms (longest frame ${Math.round(settling)} ms)`,
    );
    assert(now.startsWith(large), 'The lines of the large drawing are not the lines they were.');
    equal(objectLines(now).length, STROKES + 1, 'how many objects the file holds after the stroke');
    assert(
      /^ {2}- \{ id: [0-9a-z]{25}, type: stroke, order: 5001, /.test(now.slice(large.length)),
      `The stroke is not the last line of the file, over all others: ${now.slice(large.length, large.length + 120)}`,
    );
    equal(status(clone), [` M ${LARGE}`], 'what git says changed after a stroke on the large drawing');
    equal(changedLines(clone, LARGE).length, 1, 'how many lines of the large drawing changed');
    equal(await page.locator('.toast').count(), 0, 'how many messages a stroke on the large drawing gives');
    assert(slowest <= FOLLOWS, `A place of the pointer took ${slowest} ms to show, over ${FOLLOWS} ms.`);
    assert(
      drawing <= ANSWERS,
      `The page drew no frame for ${Math.round(drawing)} ms while the stroke was drawn, over ${ANSWERS} ms.`,
    );
    assert(writing <= WRITTEN, `The stroke was in the file after ${writing} ms, over ${WRITTEN} ms.`);
  } finally {
    await program.stop();
  }
});

await test('large selection: on a drawing of five thousand strokes a hundred objects and more are selected with a frame and move with the pointer, the page goes on answering meanwhile, and the move is the lines of those objects in the file and no other (SC-005)', async ({
  another,
  errors,
}) => {
  /* as for a stroke on the large drawing: how long the page may take to show the selection where the pointer came to,
     and how long it may go without drawing a frame meanwhile; and within how long the file holds the move */
  const [FOLLOWS, ANSWERS, WRITTEN] = [250, 400, 2000];
  const large = largeFile();
  const { program, clone, page } = await charging(another, errors, clone => {
    return put(clone, LARGE, large).then(() => {
      clone.git('add', '--all');
      clone.git('commit', '--quiet', '-m', 'A large drawing');
    });
  });
  try {
    await openTool(page, 'Large');
    await page.locator(`#sc[data-objects="${STROKES}"]`).waitFor({ timeout: 30000 });
    const surface = page.locator('#sc-surface');
    await surface.focus();
    await page.keyboard.press('v');
    await page.locator('#sc[data-way="select"]').waitFor();
    const room = await surface.boundingBox();
    /* a frame over the middle of what is in sight, three fifths of the room each way: the drawing shows at its
       smallest zoom, at which that is some two hundred of its strokes */
    const [left, top] = [room.x + room.width * 0.2, room.y + room.height * 0.2];
    const [right, bottom] = [left + room.width * 0.6, top + room.height * 0.6];
    await page.keyboard.down('Shift');
    await page.mouse.move(left, top);
    await page.mouse.down();
    await page.mouse.move((left + right) / 2, (top + bottom) / 2, { steps: 4 });
    await page.mouse.move(right, bottom, { steps: 4 });
    const selecting = Date.now();
    await page.mouse.up();
    await page.keyboard.up('Shift');
    await page.locator('#doc .sc-marked').waitFor({ timeout: 10000 });
    const selected = (await page.locator('#doc .sc-marked').getAttribute('data-marks')).split(' ');
    const framed = Date.now() - selecting;
    assert(selected.length >= 100, `The frame selected ${selected.length} objects, fewer than a hundred.`);
    /* the selection is dragged from the middle of its frame, place by place: its layer is where the pointer is a frame
       or so after it came there */
    const longest = await frames(page);
    const [fromX, fromY] = [(left + right) / 2, (top + bottom) / 2];
    await page.mouse.move(fromX, fromY);
    await page.mouse.down();
    await longest();
    let [slowest, before] = [0, null];
    for (let at = 1; at <= 40; at++) {
      const moved = Date.now();
      await page.mouse.move(fromX + at * 4, fromY + at * 2);
      before = await page
        .waitForFunction(
          was => {
            const placed = document.querySelector('#sc-lifted')?.getAttribute('transform');
            return placed && placed !== was && placed;
          },
          before,
          { timeout: 5000, polling: 'raf' },
        )
        .then(found => found.jsonValue());
      slowest = Math.max(slowest, Date.now() - moved);
    }
    const moving = await longest();
    equal(
      await page.locator('#sc-lifted [data-el]').count(),
      selected.length,
      'how many objects are on the layer of what is moved',
    );
    /* let go: the move is one command, and the lines of the selected objects are the lines of the file that changed */
    const letGo = Date.now();
    await page.mouse.up();
    const now = await onDisk(clone, LARGE, now => now !== large, WRITTEN + 2000);
    const writing = Date.now() - letGo;
    await page.locator('#sc:not([data-lifted])').waitFor({ timeout: 10000 });
    const shown = Date.now() - letGo;
    const settling = await longest();
    console.log(
      `      ${selected.length} of ${STROKES} objects: selected by a frame in ${framed} ms; the selection shows where the pointer came to within ${slowest} ms, and the longest frame while it moves is ${Math.round(moving)} ms; the move is in the file ${writing} ms after it was let go and in the document after ${shown} ms (longest frame ${Math.round(settling)} ms)`,
    );
    const [were, are] = [objectLines(large), objectLines(now)];
    equal(are.length, were.length, 'how many objects the file holds after the move');
    const changed = are.filter((line, at) => line !== were[at]).map(line => /^ {2}- \{ id: ([0-9a-z]+),/.exec(line)[1]);
    equal(
      [...changed].sort(),
      [...selected].sort(),
      'the objects whose lines changed, beside those that were selected',
    );
    equal(status(clone), [` M ${LARGE}`], 'what git says changed after a move on the large drawing');
    equal(await page.locator('.toast').count(), 0, 'how many messages a move on the large drawing gives');
    await page.keyboard.press('Control+z');
    await onDisk(clone, LARGE, now => now === large, 5000);
    equal(status(clone), [], 'what git says changed after the move was taken back');
    assert(
      slowest <= FOLLOWS,
      `The selection took ${slowest} ms to show where the pointer came to, over ${FOLLOWS} ms.`,
    );
    assert(
      moving <= ANSWERS,
      `The page drew no frame for ${Math.round(moving)} ms while the selection moved, over ${ANSWERS} ms.`,
    );
    assert(writing <= WRITTEN, `The move was in the file after ${writing} ms, over ${WRITTEN} ms.`);
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of the Scribbles documents of a clone in a browser'));
