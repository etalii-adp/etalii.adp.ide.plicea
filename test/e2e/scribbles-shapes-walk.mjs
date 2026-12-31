/* The primitives of a Scribbles document (spec 100, user story 2, step 4), made on a document that is open in the page
   and holds nothing. The online version and a clone make the same gestures, so they are written once: the Toolbox offers the
   primitives group by group, each with its drawing and its name, and its search finds one by its name; a primitive of
   every group is dragged to where it is let go, one is added by a double click, and one at another zoom; a shape is
   given a fill, a fill by its value and none again, another line color, size and stroke type; it is moved, scaled
   and turned; and each is taken back and done again. Where the document is a file, read gives what the file holds: a
   primitive that is dropped is one added line, and a change of a shape is a change of its line alone. */
import {
  allOf,
  drawnOnce,
  fail,
  field,
  idOf,
  linesOf,
  near,
  objectsOf,
  panel,
  roomOf,
  same,
  sheetOf,
  shows,
  viewOf,
  wayOf,
} from './scribbles-walk.mjs';
import { quiet } from './page.mjs';

/* the groups the Toolbox offers a note and the primitives in, and how many each has */
const GROUPS = [
  ['Notes', 1],
  ['Basic shapes', 10],
  ['Arrows', 8],
  ['Flowchart', 9],
  ['Callouts', 6],
  ['People and devices', 6],
  ['Symbols', 9],
];
/* a primitive of every group, with the size it is dropped at and where the walk lets it go, as a place of the drawing
   that is in sight in the smallest window a walk is made in */
const DROPPED = [
  ['basic/rectangle', 'Rectangle', 120, 80, [90, 70]],
  ['arrows/right', 'Arrow right', 120, 60, [250, 70]],
  ['flowchart/decision', 'Decision', 120, 90, [410, 70]],
  ['callouts/speech', 'Speech bubble', 140, 100, [100, 220]],
  ['people/person', 'Person', 60, 100, [250, 220]],
  ['symbols/heart', 'Heart', 90, 80, [400, 220]],
];
/* a place of the drawing where the walk has nothing */
const EMPTY = [540, 330];

/* the shapes that are drawn, from the one under all to the one over all, each where the document has it and as it is
   drawn: its place, its size and how far it is turned, in the units of the drawing, its line and what its forms are
   filled with */
const shapesOf = page =>
  allOf(page, '#sc-plane [data-el][data-type="shape"]', list =>
    list.map(element => {
      const placed = element.getAttribute('transform') ?? '';
      const [, x, y] = /^translate\((-?[\d.]+) (-?[\d.]+)\)/.exec(placed) ?? [];
      const [, turned] = / rotate\((-?[\d.]+) /.exec(placed) ?? [];
      const box = element.getBBox();
      const round = value => Math.round(value * 10) / 10;
      return {
        id: element.dataset.el,
        primitive: element.dataset.primitive,
        dash: element.dataset.dash,
        colour: element.getAttribute('stroke'),
        size: Number(element.getAttribute('stroke-width')),
        dashes: element.getAttribute('stroke-dasharray'),
        fills: [...element.children].map(form => form.getAttribute('fill')),
        x: Number(x),
        y: Number(y),
        width: round(box.width),
        height: round(box.height),
        rotation: Number(turned ?? 0),
      };
    }),
  );
const boxOf = ({ x, y, width, height, rotation }) => ({ x, y, width, height, rotation });
const about = (one, other, by = 0.11) =>
  Object.keys(other).every(key => typeof other[key] !== 'number' || near(one[key], other[key], by));
const selectedOf = async page => {
  const frame = page.locator('#doc .sc-marked');
  return (await frame.count()) ? (await frame.getAttribute('data-marks')).split(' ').filter(Boolean) : [];
};
const lineOf = (text, id) => linesOf(text).find(line => idOf(line) === id);
/* what the Toolbox shows of what can be added: the groups, each with the names of its entries */
const offeredOf = page =>
  page.locator('#toolbox').evaluate(box => {
    const groups = [];
    for (const child of box.children) {
      if (child.matches('.tx-g')) {
        groups.push([child.textContent.trim(), []]);
      } else if (child.dataset.entry) {
        groups[groups.length - 1][1].push(child.textContent.trim());
      }
    }
    /* the groups of what is added: the ways to work have a group of their own, which holds no entry */
    return groups.filter(([, entries]) => entries.length);
  });
const entry = (page, primitive) => page.locator(`#toolbox [data-entry="shape:${primitive}"]`);
const seek = async (page, text) => {
  await quiet(page);
  await page.locator('#tx-q').fill(text);
};

/* Walks drawing shapes on a scribble. */
export async function shapes(page, { read } = {}) {
  const tool = page.locator('#doc .tool');
  const text = async () => (read ? await read() : '');
  if (await objectsOf(page)) {
    fail('the document holds something before anything is added');
  }
  const once = await drawnOnce(page);
  /* a place of the drawing as a place of the page, wherever the surface is and however far it is zoomed */
  const at = async (x, y) => {
    const [view, room] = [await viewOf(page), await roomOf(page)];
    return [room.x + view.x + x * view.k, room.y + view.y + y * view.k];
  };
  const click = async (x, y) => page.mouse.click(...(await at(x, y)));
  const pull = async (from, to, { held, meanwhile } = {}) => {
    const [fromX, fromY] = await at(...from);
    const [toX, toY] = await at(...to);
    if (held) {
      await page.keyboard.down(held);
    }
    await page.mouse.move(fromX, fromY);
    await page.mouse.down();
    await page.mouse.move((fromX + toX) / 2, (fromY + toY) / 2, { steps: 3 });
    await page.mouse.move(toX, toY, { steps: 3 });
    await meanwhile?.();
    await page.mouse.up();
    if (held) {
      await page.keyboard.up(held);
    }
  };
  const handle = async name => {
    const box = await tool.locator(`#sc-frame [data-handle="${name}"]`).boundingBox();
    if (!box) {
      fail(`the frame has no handle "${name}"`);
    }
    const [view, room] = [await viewOf(page), await roomOf(page)];
    return [(box.x + box.width / 2 - room.x - view.x) / view.k, (box.y + box.height / 2 - room.y - view.y) / view.k];
  };
  const selected = (what, ids) => shows(`what is selected after ${what}`, () => selectedOf(page), ids);
  const holds = (what, count) =>
    shows(`how many objects the document holds after ${what}`, () => objectsOf(page), count);
  const one = async id => (await shapesOf(page)).find(shape => shape.id === id);
  const is = (what, id, box) =>
    shows(
      `where the shape is after ${what}`,
      async () => boxOf((await one(id)) ?? {}),
      now => about(now, box),
    );
  const looks = (what, id, key, expected) =>
    shows(`${key} of the shape after ${what}`, async () => (await one(id))?.[key], expected);
  const said = what =>
    page
      .locator('.toast, [data-panel="problems"] .prb > button', { hasText: what })
      .first()
      .waitFor({ state: 'attached', timeout: 3000 })
      .catch(() => fail(`the history does not say "${what}"`));
  const undo = async what => {
    await page.keyboard.press('Control+z');
    await said(`Undid: ${what}`);
  };
  const redo = async what => {
    await page.keyboard.press('Control+y');
    await said(`Redid: ${what}`);
  };
  /* the line of a shape in the file once it is as expected, within a second; no other line is another one */
  const filed = async (what, id, expected, before) => {
    if (!read) {
      return '';
    }
    const now = await shows(
      `the line of the shape in the file after ${what}`,
      async () => lineOf(await read(), id) ?? '',
      expected,
      1000,
    );
    if (before !== undefined) {
      const others = file => linesOf(file).filter(line => idOf(line) !== id);
      if (!same(others(await read()), others(before))) {
        fail(`${what} changed another line of the file`);
      }
    }
    return now;
  };

  /* ---- the Toolbox offers the primitives group by group, each with its drawing and its name (FR-015) ---- */
  await panel(page, 'toolbox');
  /* the groups of primitives besides Basic shapes show folded until they are opened; the ways to work show open */
  const shut = page.locator('#toolbox .tx-g.shut');
  const folded = await shut.evaluateAll(heads => heads.map(head => head.textContent.trim()));
  if (!same(folded, ['Arrows', 'Flowchart', 'Callouts', 'People and devices', 'Symbols'])) {
    fail(`the Toolbox shows ${JSON.stringify(folded)} folded`);
  }
  while (await shut.count()) {
    await shut.first().click();
  }
  const offered = await offeredOf(page);
  if (
    !same(
      offered.map(([title, entries]) => [title, entries.length]),
      GROUPS,
    )
  ) {
    fail(`the Toolbox offers the groups ${JSON.stringify(offered.map(([title, entries]) => [title, entries.length]))}`);
  }
  const names = offered.flatMap(([, entries]) => entries);
  if (new Set(names).size !== names.length || names.some(name => !name)) {
    fail('two primitives have one name, or none');
  }
  const undrawn = await page
    .locator('#toolbox [data-entry^="shape:"]')
    .evaluateAll(list =>
      list.filter(button => !button.querySelector('.tx-d svg g > *')).map(button => button.dataset.entry),
    );
  if (undrawn.length) {
    fail(`the Toolbox shows no drawing of ${undrawn}`);
  }
  const how = (await page.locator('#toolbox .tx-note').innerText()).trim();
  if (how !== 'Double-click to add, or drag onto the surface.') {
    fail(`the Toolbox says how to add as: ${how}`);
  }

  /* ---- its search finds a primitive by its name, in whatever case, and says so where it finds none ---- */
  const search = page.locator('#tx-q');
  if ((await search.getAttribute('placeholder')) !== 'Search shapes') {
    fail('the search of the Toolbox does not say what it searches');
  }
  await seek(page, 'arrow');
  await shows('what the search finds for "arrow"', () => offeredOf(page), [
    [
      'Arrows',
      ['Arrow right', 'Arrow left', 'Arrow up', 'Arrow down', 'Arrow both ways', 'Bent arrow', 'U-turn arrow'],
    ],
  ]);
  /* the ways to work are no part of what is searched: they stay */
  if ((await page.locator('#toolbox [data-way]').count()) !== 14) {
    fail('a search takes the ways to work away');
  }
  await seek(page, 'DATA');
  await shows('what the search finds for "DATA"', () => offeredOf(page), [['Flowchart', ['Data', 'Database']]]);
  if ((await search.evaluate(input => document.activeElement === input)) !== true) {
    fail('the search loses the focus while it is typed in');
  }
  await seek(page, 'zzz');
  await shows('what the search finds for "zzz"', () => offeredOf(page), []);
  await shows(
    'what the Toolbox says where the search finds nothing',
    async () => (await page.locator('#toolbox .tx-note').innerText()).trim(),
    'Nothing here is called "zzz".',
  );
  await seek(page, '');
  await shows(
    'how many names show once the search is empty',
    async () => (await offeredOf(page)).flat(2).length,
    49 + 7,
  );

  /* ---- a primitive of every group is dragged from the Toolbox to where it is let go (FR-016) ---- */
  const made = [];
  for (const [primitive, name, width, height, place] of DROPPED) {
    const before = await text();
    /* found by the search, as a person finds it among forty-eight */
    await panel(page, 'toolbox');
    await seek(page, name);
    /* scrolled to where it is in sight, as a person scrolls a list that shares its side with the Properties */
    await entry(page, primitive).scrollIntoViewIfNeeded();
    const from = await entry(page, primitive).boundingBox();
    if (!from) {
      fail(`the search for "${name}" does not show ${primitive}`);
    }
    const [toX, toY] = await at(...place);
    await page.mouse.move(from.x + 40, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 20, from.y + from.height / 2 + 12, { steps: 3 });
    if (!made.length) {
      /* what is dragged follows the pointer with its drawing and its name */
      const ghost = page.locator('.tx-ghost');
      await ghost.waitFor();
      if ((await ghost.innerText()).trim() !== name) {
        fail(`what follows the pointer says "${await ghost.innerText()}"`);
      }
      if (!(await ghost.locator('.tx-d svg').count())) {
        fail('what follows the pointer has no drawing');
      }
    }
    await page.mouse.move(toX, toY, { steps: 4 });
    if (!made.length && !(await page.locator('#doc.tx-over').count())) {
      fail('the document area does not show that it takes a primitive');
    }
    await page.mouse.up();
    await holds(`${name} is dropped`, made.length + 1);
    const drawn = await shapesOf(page);
    const shape = drawn[drawn.length - 1];
    if (made.includes(shape.id) || shape.primitive !== primitive) {
      fail(`what lies over all after ${name} is dropped is ${JSON.stringify(shape)}`);
    }
    made.push(shape.id);
    /* its middle is where it was let go, at the size its primitive is dropped at; nothing of its look is said */
    await is(`${name} is dropped`, shape.id, {
      x: place[0] - width / 2,
      y: place[1] - height / 2,
      width,
      height,
      rotation: 0,
    });
    if (shape.colour !== 'var(--fg)' || shape.size !== 2 || shape.dashes !== null || shape.dash !== 'solid') {
      fail(`the line of ${name} as it is dropped is ${JSON.stringify(shape)}`);
    }
    /* it is selected, and Select is the way from then on, so that it is moved and not drawn over */
    await selected(`${name} is dropped`, [shape.id]);
    await shows('the way after a primitive is dropped', () => wayOf(page), 'select');
    if (read) {
      const line = await filed(
        `${name} is dropped`,
        shape.id,
        now =>
          new RegExp(
            `^  - \\{ id: ${shape.id}, type: shape, order: \\d+, x: -?[\\d.]+, y: -?[\\d.]+, width: ${width}, height: ${height}, primitive: ${primitive} \\}$`,
          ).test(now),
        before,
      );
      /* one added line, and no other change; the first object of a file is under the line that says it has objects */
      const HEAD = 'objects:';
      const [was, now] = [before.split('\n'), (await read()).split('\n')];
      if (
        now.length !== was.length + (was.includes(HEAD) ? 1 : 2) ||
        !same(
          now.filter(one => one !== line && one !== HEAD),
          was.filter(one => one !== HEAD),
        )
      ) {
        fail(`${name} that is dropped is not one added line of the file`);
      }
    }
  }
  const [rectangle] = made;
  await panel(page, 'properties');
  await shows('the sheet of a shape that was dropped', () => sheetOf(page), 'Shape Heart');
  /* taken back and done again */
  await undo('Add shape');
  await holds('Undo of a primitive that was dropped', 5);
  await redo('Add shape');
  await holds('Redo of a primitive that was dropped', 6);
  await is('Redo of a primitive that was dropped', made[5], { x: 355, y: 180, width: 90, height: 80, rotation: 0 });

  /* ---- a double click adds one in the middle of what is in sight ---- */
  await panel(page, 'toolbox');
  await seek(page, 'star');
  let before = await text();
  await entry(page, 'basic/star').dblclick();
  await holds('a double click on a primitive', 7);
  let drawn = await shapesOf(page);
  const star = drawn[drawn.length - 1];
  let [view, room] = [await viewOf(page), await roomOf(page)];
  await is('a double click on a primitive', star.id, {
    x: (room.width / 2 - view.x) / view.k - 50,
    y: (room.height / 2 - view.y) / view.k - 48,
    width: 100,
    height: 96,
    rotation: 0,
  });
  await selected('a double click on a primitive', [star.id]);
  if (read && linesOf(await read()).length !== linesOf(before).length + 1) {
    fail('a primitive added by a double click is not one line more');
  }

  /* ---- at another zoom a primitive is as large on the screen: half the size in the drawing at 200% ---- */
  await page.locator('#sc-in').click();
  await shows('that the surface is zoomed in', async () => (await viewOf(page)).k > 1, true);
  [view, room] = [await viewOf(page), await roomOf(page)];
  await seek(page, 'ellipse');
  await entry(page, 'basic/ellipse').scrollIntoViewIfNeeded();
  const from = await entry(page, 'basic/ellipse').boundingBox();
  const let_go = [room.x + room.width * 0.75, room.y + room.height * 0.8];
  await page.mouse.move(from.x + 40, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y + from.height / 2 + 12, { steps: 3 });
  await page.mouse.move(...let_go, { steps: 4 });
  await page.mouse.up();
  await holds('a primitive is dropped at another zoom', 8);
  drawn = await shapesOf(page);
  const ellipse = drawn[drawn.length - 1];
  const [wide, high] = [120 / view.k, 80 / view.k];
  await is('a primitive is dropped at another zoom', ellipse.id, {
    x: (let_go[0] - room.x - view.x) / view.k - wide / 2,
    y: (let_go[1] - room.y - view.y) / view.k - high / 2,
    width: wide,
    height: high,
    rotation: 0,
  });
  /* its line is as wide as that of every other shape: a width is of the drawing, and not of the size */
  await looks('a primitive is dropped at another zoom', ellipse.id, 'size', 2);
  await undo('Add shape');
  await holds('Undo of the primitive at another zoom', 7);
  await undo('Add shape');
  await holds('Undo of the primitive of the double click', 6);
  await page.locator('#sc-out').click();
  await seek(page, '');

  /* ---- a shape with no fill is clicked on its line, and what is within it is not the shape ---- */
  await click(...EMPTY);
  await selected('a click on the empty surface', []);
  await click(90, 70);
  await selected('a click within a shape that has no fill', []);
  await click(90, 30);
  await selected('a click on the line of a shape', [rectangle]);
  await panel(page, 'properties');
  await shows('the sheet of a shape', () => sheetOf(page), 'Shape Rectangle');
  const rows = await page
    .locator('[data-panel="properties"] .pr')
    .evaluateAll(list => list.map(row => row.firstElementChild.textContent.trim()));
  if (!same(rows, ['Stroke type', 'Size', 'Color', 'Color value', 'Fill', 'Fill value'])) {
    fail(`the sheet of a shape has the rows ${JSON.stringify(rows)}`);
  }
  const picked = label =>
    field(page, label)
      .locator('.sw.on')
      .evaluateAll(list => list.map(swatch => swatch.dataset.sw));
  await shows('the fill the Properties show of a shape that has none', () => picked('Fill'), ['none']);
  await shows('the color the Properties show of a shape', () => picked('Color'), ['ink']);

  /* ---- a fill, a fill by its value and none again (FR-017), each taken back and done again ---- */
  before = await text();
  await field(page, 'Fill').locator('[data-sw="yellow"]').click();
  await looks('a fill', rectangle, 'fills', ['var(--yellow)']);
  await shows('the fill the Properties show after a fill', () => picked('Fill'), ['yellow']);
  await selected('a fill', [rectangle]);
  await filed('a fill', rectangle, line => line.endsWith(' primitive: basic/rectangle, fill: yellow }'), before);
  await undo('Change shape');
  await looks('Undo of a fill', rectangle, 'fills', ['none']);
  await redo('Change shape');
  await looks('Redo of a fill', rectangle, 'fills', ['var(--yellow)']);
  /* with a fill it is clicked anywhere in its box */
  await click(...EMPTY);
  await selected('a click on the empty surface', []);
  await click(90, 70);
  await selected('a click within a shape that has a fill', [rectangle]);
  const value = field(page, 'Fill value');
  await value.fill('#12AB34');
  await value.press('Enter');
  await looks('a fill by its value', rectangle, 'fills', ['#12ab34']);
  await shows('the fill the Properties show after a value', () => picked('Fill'), []);
  await filed('a fill by its value', rectangle, line => line.endsWith(' fill: "#12ab34" }'));
  /* what is no color is said, and changes nothing */
  await field(page, 'Fill value').fill('green-ish');
  await field(page, 'Fill value').press('Enter');
  await page
    .locator('.toast, [data-panel="problems"] .prb > button', { hasText: 'A color value is written as #rrggbb' })
    .first()
    .waitFor({ state: 'attached' });
  await looks('a fill that is no color', rectangle, 'fills', ['#12ab34']);
  await field(page, 'Fill').locator('[data-sw="none"]').click();
  await looks('no fill', rectangle, 'fills', ['none']);
  await filed('no fill', rectangle, line => line.endsWith(' primitive: basic/rectangle }'), before);
  await undo('Change shape');
  await looks('Undo of no fill', rectangle, 'fills', ['#12ab34']);
  await field(page, 'Fill').locator('[data-sw="yellow"]').click();
  await looks('a fill again', rectangle, 'fills', ['var(--yellow)']);

  /* ---- another line color, size and stroke type ---- */
  before = await text();
  await field(page, 'Color').locator('[data-sw="red"]').click();
  await looks('a line color', rectangle, 'colour', 'var(--red)');
  await field(page, 'Size').selectOption('6');
  await looks('a size', rectangle, 'size', 6);
  await field(page, 'Stroke type').selectOption('dashed');
  await looks('a stroke type', rectangle, 'dash', 'dashed');
  if (!(await one(rectangle)).dashes) {
    fail('a dashed shape is drawn with no dashes');
  }
  await looks('a stroke type', rectangle, 'fills', ['var(--yellow)']);
  await filed(
    'a line color, a size and a stroke type',
    rectangle,
    line => line.endsWith(' primitive: basic/rectangle, fill: yellow, size: 6, dash: dashed, colour: red }'),
    before,
  );
  await undo('Change shape');
  await looks('Undo of a stroke type', rectangle, 'dash', 'solid');
  await undo('Change shape');
  await looks('Undo of a size', rectangle, 'size', 2);
  await undo('Change shape');
  await looks('Undo of a line color', rectangle, 'colour', 'var(--fg)');
  for (const [key, expected] of [
    ['colour', 'var(--red)'],
    ['size', 6],
    ['dash', 'dashed'],
  ]) {
    await redo('Change shape');
    await looks(`Redo of a ${key}`, rectangle, key, expected);
  }

  /* ---- it is moved, scaled and turned as every object; its line stays as wide as it was (FR-017) ---- */
  before = await text();
  await pull([90, 70], [130, 100]);
  await is('a move', rectangle, { x: 70, y: 60, width: 120, height: 80, rotation: 0 });
  await filed('a move', rectangle, line => /, x: 70, y: 60, width: 120, height: 80, primitive: /.test(line), before);
  await undo('Move shape');
  await is('Undo of a move', rectangle, { x: 30, y: 30, width: 120, height: 80, rotation: 0 });
  await redo('Move shape');
  await is('Redo of a move', rectangle, { x: 70, y: 60, width: 120, height: 80, rotation: 0 });
  let grip = await handle('se');
  await pull(grip, [grip[0] + 60, grip[1]]);
  await is('a corner dragged out', rectangle, { x: 70, y: 60, width: 180, height: 120, rotation: 0 });
  await looks('a scaling', rectangle, 'size', 6);
  await filed('a scaling', rectangle, line => /, x: 70, y: 60, width: 180, height: 120, primitive: /.test(line));
  await undo('Scale shape');
  await is('Undo of a scaling', rectangle, { x: 70, y: 60, width: 120, height: 80, rotation: 0 });
  await redo('Scale shape');
  await is('Redo of a scaling', rectangle, { x: 70, y: 60, width: 180, height: 120, rotation: 0 });
  await undo('Scale shape');
  /* the toast of the first Undo of the scaling may still show: the turn grip is read once the frame is back */
  await is('Undo of a scaling', rectangle, { x: 70, y: 60, width: 120, height: 80, rotation: 0 });
  grip = await handle('turn');
  await pull(grip, [130 + 90, 100 + 5], { held: 'Shift' });
  await is('a quarter turn', rectangle, { x: 70, y: 60, width: 120, height: 80, rotation: 90 });
  await filed('a turn', rectangle, line => /, width: 120, height: 80, rotation: 90, primitive: /.test(line));
  await undo('Turn shape');
  await is('Undo of a turn', rectangle, { x: 70, y: 60, width: 120, height: 80, rotation: 0 });
  await redo('Turn shape');
  await is('Redo of a turn', rectangle, { x: 70, y: 60, width: 120, height: 80, rotation: 90 });
  await selected('a turn', [rectangle]);

  await holds('everything', 6);
  await once('the walk of the primitives');
  const errors = await page.locator('.toast.err').count();
  if (errors) {
    fail(`an error was said: ${await page.locator('.toast.err').allInnerTexts()}`);
  }
}

/* On a document that cannot be changed the Toolbox shows the primitives and adds none of them: the ten basic shapes,
   and the other groups folded, as on any document. */
export async function shapesOnly(page) {
  await panel(page, 'toolbox');
  const entries = page.locator('#toolbox [data-entry^="shape:"]');
  await shows('how many primitives a document that cannot be changed is shown', () => entries.count(), 10);
  const open = await page.locator('#toolbox [data-entry^="shape:"]:not(:disabled)').count();
  if (open) {
    fail(`${open} primitives can be added to a document that cannot be changed`);
  }
  const were = await objectsOf(page);
  await entries.first().scrollIntoViewIfNeeded();
  const [from, room] = [await entries.first().boundingBox(), await roomOf(page)];
  await page.mouse.move(from.x + 40, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y + from.height / 2 + 12, { steps: 3 });
  await page.mouse.move(room.x + room.width / 2, room.y + room.height / 2, { steps: 4 });
  if (await page.locator('.tx-ghost').count()) {
    fail('a primitive is dragged onto a document that cannot be changed');
  }
  await page.mouse.up();
  await entries.first().dblclick({ force: true });
  await page.waitForTimeout(300);
  if ((await objectsOf(page)) !== were) {
    fail('a primitive was added to a document that cannot be changed');
  }
}
