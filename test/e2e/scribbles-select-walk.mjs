/* Selecting in a Scribbles document, and what is done to a selection (spec 100, user story 3), made on a document that
   is open in the page and holds nothing. The online version and a clone make the same gestures, so they are written once:
   one object and several are selected by a click, by Shift and Ctrl and a click, by a frame and by Select All; moved,
   scaled, turned, given another colour and deleted; copied and pasted twice in the same document and once into
   another; cut; duplicated; brought to the front and sent to the back, which is still so after the page is loaded
   again; and each is taken back and done again. Where the document is a file, read gives what the file holds, and
   after each gesture it differs in the lines data-model.md names for it. */
import {
  allOf,
  chooseWay,
  drag,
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

/* the objects that are drawn, from the one under all to the one over all, each where the document has it: its place,
   its size and how far it is turned, in the units of the drawing, whatever the zoom and wherever it is drawn */
const drawnOf = page =>
  allOf(page, '#sc-plane [data-el]', list =>
    list.map(element => {
      const placed = element.getAttribute('transform') ?? '';
      const [, x, y] = /^translate\((-?[\d.]+) (-?[\d.]+)\)/.exec(placed) ?? [];
      const [, turned] = / rotate\((-?[\d.]+) /.exec(placed) ?? [];
      const line = element.matches('path') ? element : element.querySelector('path');
      const box = line.getBBox();
      const round = value => Math.round(value * 10) / 10;
      return {
        id: element.dataset.el,
        pen: element.dataset.pen,
        colour: element.matches('path') ? element.getAttribute('stroke') : line.getAttribute('fill'),
        x: Number(x),
        y: Number(y),
        width: round(box.width),
        height: round(box.height),
        rotation: Number(turned ?? 0),
      };
    }),
  );
const idsOf = async page => (await drawnOf(page)).map(object => object.id);
/* what is selected, by the ids the frame names, in the order of the document */
const selectedOf = async page => {
  const frame = page.locator('#doc .sc-marked');
  return (await frame.count()) ? (await frame.getAttribute('data-marks')).split(' ').filter(Boolean) : [];
};
const boxOf = ({ x, y, width, height, rotation }) => ({ x, y, width, height, rotation });
/* a box that is another one, moved */
const movedBy = (box, dx, dy) => ({ ...box, x: box.x + dx, y: box.y + dy });
const about = (one, other, by = 0.11) =>
  Object.keys(other).every(key => typeof other[key] !== 'number' || near(one[key], other[key], by));
/* what the file says of an object: the numbers of its line, and its line */
const lineOf = (text, id) => linesOf(text).find(line => idOf(line) === id);
const numberOf = (line, key) => {
  const found = new RegExp(`[{ ]${key}: (-?[\\d.]+)`).exec(line ?? '');
  return found ? Number(found[1]) : undefined;
};
const saidOf = line =>
  Object.fromEntries(
    ['order', 'x', 'y', 'width', 'height', 'rotation'].map(key => [
      key,
      numberOf(line, key) ?? (key === 'rotation' ? 0 : undefined),
    ]),
  );

/* a place of the drawing where the walk draws nothing, in sight in the smallest window a walk is made in */
const EMPTY = [540, 330];

/* a line of a menu that is open, by what it is called */
const menuLine = (page, label) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${label}")`) }).first();

/* The walk. another opens another Scribbles document that holds nothing, and back opens this one again; again loads
   the page anew, or starts the program again, with this document open. */
export async function selects(page, { read, another, back, again } = {}) {
  const tool = page.locator('#doc .tool');
  const surface = tool.locator('#sc-surface');
  const text = async () => (read ? await read() : '');
  if (await objectsOf(page)) {
    fail('the document holds something before anything is drawn');
  }
  /* nothing is copied yet in this browser, whatever another walk left in it */
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) {
      if (key.endsWith('-copied')) {
        localStorage.removeItem(key);
      }
    }
  });
  const once = await drawnOnce(page);
  /* a place of the drawing as a place of the page, wherever the surface is and however far it is zoomed */
  const at = async (x, y) => {
    const [view, room] = [await viewOf(page), await roomOf(page)];
    return [room.x + view.x + x * view.k, room.y + view.y + y * view.k];
  };
  const click = async (x, y, held, button = 'left') => {
    const [px, py] = await at(x, y);
    if (held) {
      await page.keyboard.down(held);
    }
    await page.mouse.click(px, py, { button });
    if (held) {
      await page.keyboard.up(held);
    }
  };
  /* drags from a place of the drawing to another, in steps; meanwhile is called before the button is let go */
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
  /* where a handle of the frame is, as a place of the drawing */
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
  const one = async id => (await drawnOf(page)).find(object => object.id === id);
  const is = (what, id, box) =>
    shows(
      `where the object is after ${what}`,
      async () => boxOf((await one(id)) ?? {}),
      now => about(now, box),
    );
  /* what the history says it took back or did again */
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
  /* the file once it says of an object what is expected of it, within a second; the other lines are as they were */
  const filed = async (what, id, expected, before) => {
    if (!read) {
      return '';
    }
    const now = await shows(
      `the line of the object in the file after ${what}`,
      async () => lineOf(await read(), id) ?? '',
      line => about(saidOf(line), expected),
      1000,
    );
    if (before) {
      const others = file => linesOf(file).filter(line => idOf(line) !== id);
      if (!same(others(await read()), others(before))) {
        fail(`${what} changed another line of the file`);
      }
    }
    return now;
  };

  /* ---- three strokes, each a straight line of sixty by forty: a pen, a marker and a pencil ---- */
  const made = [];
  for (const [pen, from] of [
    ['pen', [100, 100]],
    ['marker', [260, 100]],
    ['pencil', [420, 100]],
  ]) {
    await chooseWay(page, pen);
    await drag(page, [from, [from[0] + 60, from[1] + 40]]);
    await holds(`a stroke of a ${pen}`, made.length + 1);
    await shows('how many strokes wait to be written', () => page.locator('#sc').getAttribute('data-waiting'), '0');
    made.push((await idsOf(page)).find(id => !made.includes(id)));
  }
  const [a, b, c] = made;
  await chooseWay(page, 'select');
  await is('it was drawn', a, { x: 100, y: 100, width: 60, height: 40, rotation: 0 });
  await is('it was drawn', b, { x: 260, y: 100, width: 60, height: 40, rotation: 0 });
  /* a paste with nothing copied from a drawing does nothing */
  await surface.focus();
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(200);
  if ((await objectsOf(page)) !== 3) {
    fail('a paste with nothing copied changed the document');
  }

  /* ---- a click selects one alone; Shift or Ctrl and a click add one or take it out (FR-028) ---- */
  await click(130, 120);
  await selected('a click on a stroke', [a]);
  await shows(
    'how many handles the frame of a selection has',
    () => tool.locator('#sc-frame [data-handle]').count(),
    9,
  );
  await panel(page, 'properties');
  await shows('the sheet of one stroke', () => sheetOf(page), 'Stroke Pen');
  await click(290, 120, 'Shift');
  await selected('Shift and a click on a second stroke', [a, b]);
  await shows('the sheet of two strokes', () => sheetOf(page), '2 objects Selected together');
  /* what the two have the same shows; what they differ in says that they differ (FR-030) */
  await shows('the stroke type of two solid strokes', () => field(page, 'Stroke type').inputValue(), 'solid');
  for (const label of ['Pen type', 'Size', 'Colour']) {
    if ((await field(page, label).getAttribute('data-differs')) === null) {
      fail(`"${label}" of a pen and a marker does not say that they differ`);
    }
  }
  if ((await field(page, 'Stroke type').getAttribute('data-differs')) !== null) {
    fail('the stroke type of two solid strokes says that they differ');
  }
  if (await field(page, 'Colour').locator('.sw.on').count()) {
    fail('a colour is picked for two strokes that differ in it');
  }
  await click(290, 120, 'Shift');
  await selected('Shift and a click on a stroke that is selected', [a]);
  await click(450, 120, 'Control');
  await selected('Ctrl and a click on a third stroke', [a, c]);
  await click(450, 120, 'Control');
  await selected('Ctrl and a click on a stroke that is selected', [a]);
  /* a click on the empty surface selects nothing */
  await click(...EMPTY);
  await selected('a click on the empty surface', []);
  await page.locator('#p-name').waitFor();

  /* ---- a drag with Shift held draws a frame that selects what it touches ---- */
  await pull([240, 70], [500, 170], {
    held: 'Shift',
    meanwhile: async () => {
      const drawn = Number(await tool.locator('#sc-band').getAttribute('width'));
      if (!near(drawn, 260, 2)) {
        fail(`the frame that is drawn is ${drawn} wide while it is dragged over 260`);
      }
    },
  });
  await selected('a frame around the second and the third stroke', [b, c]);
  if (Number(await tool.locator('#sc-band').getAttribute('width'))) {
    fail('the frame that was drawn still shows');
  }
  /* a frame that touches the first as well adds it to what is selected */
  await pull([90, 115], [140, 125], { held: 'Shift' });
  await selected('a frame over the first stroke as well', [a, b, c]);
  /* Escape selects nothing, and Select All everything */
  await page.keyboard.press('Escape');
  await selected('Escape', []);
  await page.keyboard.press('Control+a');
  await selected('Select All', [a, b, c]);
  await page.keyboard.press('Escape');
  await selected('Escape', []);

  /* ---- with Select chosen a drag from the empty surface draws a frame that selects what it touches, instead of
     what was selected, and the surface stays where it is ---- */
  await click(130, 120);
  await selected('a click on a stroke', [a]);
  const unmoved = await viewOf(page);
  await pull([240, 70], [500, 170], {
    meanwhile: async () => {
      const drawn = Number(await tool.locator('#sc-band').getAttribute('width'));
      if (!near(drawn, 260, 2)) {
        fail(`the frame that is drawn without Shift is ${drawn} wide while it is dragged over 260`);
      }
    },
  });
  await selected('a frame drawn from the empty surface', [b, c]);
  if (!same(await viewOf(page), unmoved)) {
    fail('a drag from the empty surface with Select chosen moved the surface');
  }
  /* a frame that touches nothing selects nothing */
  await pull([EMPTY[0] - 20, EMPTY[1] - 20], EMPTY);
  await selected('a frame over the empty surface', []);

  /* ---- Shift held over the drawing chooses Select; once something is selected meanwhile, Select stays chosen when
     Shift is let go, and so does what was selected ---- */
  await chooseWay(page, 'pen');
  const [overX, overY] = await at(...EMPTY);
  await page.mouse.move(overX, overY);
  await page.keyboard.down('Shift');
  await shows('the way while Shift is held over the drawing', () => wayOf(page), 'select');
  await pull([240, 70], [500, 170]);
  await selected('a frame drawn with Shift held over a pen', [b, c]);
  await page.keyboard.up('Shift');
  await shows('the way after Shift is let go with something selected', () => wayOf(page), 'select');
  await selected('Shift let go', [b, c]);
  /* with nothing selected meanwhile the pen is chosen again */
  await page.keyboard.press('Escape');
  await chooseWay(page, 'pen');
  await page.mouse.move(overX, overY);
  await page.keyboard.down('Shift');
  await shows('the way while Shift is held over the drawing again', () => wayOf(page), 'select');
  await page.keyboard.up('Shift');
  await shows('the way after Shift is let go with nothing selected', () => wayOf(page), 'pen');
  await chooseWay(page, 'select');
  await page.keyboard.press('Escape');
  await selected('Escape', []);

  /* ---- a selection is moved by a drag: on a layer of its own meanwhile, and one command when it is let go ---- */
  let before = await text();
  await pull([130, 120], [180, 150], {
    meanwhile: async () => {
      if ((await page.locator('#sc').getAttribute('data-lifted')) === null) {
        fail('what is moved is on no layer');
      }
      const placed = await tool.locator('#sc-lifted').getAttribute('transform');
      if (placed !== 'translate(50 30)') {
        fail(`the layer of what is moved is placed as "${placed}"`);
      }
      const lifted = await tool.locator('#sc-lifted [data-el]').evaluateAll(list => list.map(el => el.dataset.el));
      if (!same(lifted, [a])) {
        fail(`on the layer of what is moved is ${JSON.stringify(lifted)}`);
      }
      if ((await text()) !== before) {
        fail('a move wrote the file before the pointer was let go');
      }
    },
  });
  await is('a move', a, { x: 150, y: 130, width: 60, height: 40, rotation: 0 });
  await selected('a move', [a]);
  await shows('the layer after a move', () => page.locator('#sc').getAttribute('data-lifted'), null);
  await holds('a move', 3);
  const movedLine = await filed('a move', a, { x: 150, y: 130, width: 60, height: 40 }, before);
  if (read) {
    /* the points of a stroke are counted from its box: a move leaves them as they are */
    const points = line => /points: \[[^\]]*\]/.exec(line)?.[0];
    if (points(movedLine) !== points(lineOf(before, a))) {
      fail(`a move changed the points of a stroke: ${movedLine}`);
    }
  }
  await undo('Move stroke');
  await is('Undo of a move', a, { x: 100, y: 100, width: 60, height: 40, rotation: 0 });
  await redo('Move stroke');
  await is('Redo of a move', a, { x: 150, y: 130, width: 60, height: 40, rotation: 0 });
  /* the arrow keys move it by one unit, by ten with Shift held */
  await surface.focus();
  await page.keyboard.press('ArrowRight');
  await is('the arrow to the right', a, { x: 151, y: 130, width: 60, height: 40, rotation: 0 });
  await page.keyboard.press('Shift+ArrowDown');
  await is('Shift and the arrow down', a, { x: 151, y: 140, width: 60, height: 40, rotation: 0 });
  await filed('the arrow keys', a, { x: 151, y: 140 });
  /* a drag from within the frame, beside the line, moves it as well */
  await pull([201, 148], [200, 138]);
  await is('a drag from within the frame', a, { x: 150, y: 130, width: 60, height: 40, rotation: 0 });
  /* several move together */
  await click(290, 120, 'Shift');
  await selected('Shift and a click', [a, b]);
  before = await text();
  await pull([290, 120], [290, 150]);
  await is('a move of two', a, { x: 150, y: 160, width: 60, height: 40, rotation: 0 });
  await is('a move of two', b, { x: 260, y: 130, width: 60, height: 40, rotation: 0 });
  if (read) {
    await filed('a move of two', b, { x: 260, y: 130 });
    const changed = linesOf(await read()).filter(line => !linesOf(before).includes(line));
    if (!same(changed.map(idOf).sort(), [a, b].sort())) {
      fail('a move of two changed other lines than those of the two');
    }
  }
  await undo('Move 2 objects');
  await is('Undo of a move of two', a, { x: 150, y: 130, width: 60, height: 40, rotation: 0 });
  await is('Undo of a move of two', b, { x: 260, y: 100, width: 60, height: 40, rotation: 0 });

  /* several are scaled and turned together, about the frame around them all (FR-029) */
  await selected('Undo of a move of two', [a, b]);
  let from = await handle('se');
  await pull(from, [from[0] + 170, from[1]]);
  await is('a scaling of two', a, { x: 150, y: 160, width: 120, height: 80, rotation: 0 });
  await is('a scaling of two', b, { x: 370, y: 100, width: 120, height: 80, rotation: 0 });
  await undo('Scale 2 objects');
  await is('Undo of a scaling of two', a, { x: 150, y: 130, width: 60, height: 40, rotation: 0 });
  await is('Undo of a scaling of two', b, { x: 260, y: 100, width: 60, height: 40, rotation: 0 });
  from = await handle('turn');
  await pull(from, [235 + 90, 135 + 5], { held: 'Shift' });
  await is('a turn of two', a, { x: 190, y: 60, width: 60, height: 40, rotation: 90 });
  await is('a turn of two', b, { x: 220, y: 170, width: 60, height: 40, rotation: 90 });
  await undo('Turn 2 objects');
  await is('Undo of a turn of two', a, { x: 150, y: 130, width: 60, height: 40, rotation: 0 });
  await is('Undo of a turn of two', b, { x: 260, y: 100, width: 60, height: 40, rotation: 0 });

  /* ---- a handle scales: a corner in proportion, a side its own direction, and a corner freely with Shift ---- */
  await click(...EMPTY);
  await click(180, 150);
  await selected('a click on the first stroke', [a]);
  before = await text();
  from = await handle('se');
  await pull(from, [from[0] + 60, from[1]], {
    meanwhile: async () => {
      const placed = await tool.locator('#sc-lifted').getAttribute('transform');
      if (!/ scale\(2 2\) /.test(placed ?? '')) {
        fail(`the layer of what is scaled is placed as "${placed}"`);
      }
    },
  });
  await is('a corner dragged to twice the width', a, { x: 150, y: 130, width: 120, height: 80, rotation: 0 });
  await filed('a scaling', a, { x: 150, y: 130, width: 120, height: 80 }, before);
  from = await handle('e');
  await pull(from, [from[0] + 30, from[1] + 55]);
  await is('the right side dragged out', a, { x: 150, y: 130, width: 150, height: 80, rotation: 0 });
  from = await handle('se');
  await pull(from, [from[0], from[1] + 20], { held: 'Shift' });
  await is('a corner dragged down with Shift', a, { x: 150, y: 130, width: 150, height: 100, rotation: 0 });
  await filed('three scalings', a, { x: 150, y: 130, width: 150, height: 100 });
  await undo('Scale stroke');
  await is('Undo of a scaling', a, { x: 150, y: 130, width: 150, height: 80, rotation: 0 });
  await redo('Scale stroke');

  /* ---- the handle over the frame turns: in steps of fifteen degrees with Shift held ---- */
  before = await text();
  const middle = [225, 180];
  from = await handle('turn');
  if (!near(from[0], middle[0], 1) || from[1] >= 130) {
    fail(`the handle that turns is at ${from}, not over the frame`);
  }
  await pull(from, [middle[0] + 90, middle[1] + 7], {
    held: 'Shift',
    meanwhile: async () => {
      const placed = await tool.locator('#sc-lifted').getAttribute('transform');
      if (placed !== 'rotate(90 225 180)') {
        fail(`the layer of what is turned is placed as "${placed}"`);
      }
    },
  });
  await is('a quarter turn', a, { x: 150, y: 130, width: 150, height: 100, rotation: 90 });
  await filed('a turn', a, { x: 150, y: 130, width: 150, height: 100, rotation: 90 }, before);
  /* without Shift it turns as far as the pointer goes: from the right of the middle to under it, a quarter more */
  from = await handle('turn');
  if (!near(from[1], middle[1], 1) || from[0] <= 275) {
    fail(`the handle of a frame that is turned is at ${from}`);
  }
  await pull(from, [middle[0], middle[1] + (from[0] - middle[0])]);
  await shows(
    'how far the stroke is turned after another quarter',
    async () => (await one(a))?.rotation,
    turned => near(Math.abs(turned), 180, 1.5),
  );
  await undo('Turn stroke');
  await is('Undo of a turn', a, { x: 150, y: 130, width: 150, height: 100, rotation: 90 });

  /* ---- the Properties change what several have, for all of them, as one command (FR-030) ---- */
  await click(...EMPTY);
  await click(290, 120);
  await click(450, 120, 'Shift');
  await selected('a click and Shift and a click', [b, c]);
  before = await text();
  await panel(page, 'properties');
  await field(page, 'Colour').locator('[data-sw="red"]').click();
  for (const id of [b, c]) {
    await shows('the colour of a stroke after red for two', async () => (await one(id))?.colour, 'var(--red)');
  }
  await selected('a colour for two', [b, c]);
  if ((await field(page, 'Colour').getAttribute('data-differs')) !== null) {
    fail('the colour of two red strokes says that they differ');
  }
  if (read) {
    await shows(
      'the lines of the two in the file',
      async () => {
        const file = await text();
        return [b, c].map(id => / colour: red, /.test(lineOf(file, id) ?? ''));
      },
      [true, true],
      1000,
    );
    const changed = linesOf(await read()).filter(line => !linesOf(before).includes(line));
    if (changed.length !== 2) {
      fail(`a colour for two changed ${changed.length} lines of the file`);
    }
  }
  await undo('Change 2 objects');
  await shows('the colour of the marker after Undo', async () => (await one(b))?.colour, 'var(--blue)');
  await redo('Change 2 objects');
  await shows('the colour of the marker after Redo', async () => (await one(b))?.colour, 'var(--red)');

  /* ---- copied and pasted: a copy with an id of its own, a step beside it and over everything, and selected ---- */
  await click(...EMPTY);
  await click(290, 120);
  await selected('a click on the marker', [b]);
  await page.keyboard.press('Control+c');
  before = await text();
  await page.keyboard.press('Control+v');
  await holds('a paste', 4);
  let ids = await idsOf(page);
  const pasted = ids.find(id => !made.includes(id));
  if (ids[ids.length - 1] !== pasted) {
    fail('what is pasted does not lie over everything');
  }
  await selected('a paste', [pasted]);
  await is('a paste', pasted, { x: 276, y: 116, width: 60, height: 40, rotation: 0 });
  const copy = await one(pasted);
  if (copy.pen !== 'marker' || copy.colour !== 'var(--red)') {
    fail(`a copy of a red marker is ${JSON.stringify(copy)}`);
  }
  if (read) {
    const line = await filed('a paste', pasted, { x: 276, y: 116, width: 60, height: 40 }, before);
    const highest = Math.max(...linesOf(before).map(one => numberOf(one, 'order')));
    if (numberOf(line, 'order') !== highest + 1) {
      fail(`what is pasted is not the highest in the file: ${line}`);
    }
    if (linesOf(await read()).length !== linesOf(before).length + 1) {
      fail('a paste is not one line more');
    }
  }
  /* the second time from the Edit menu */
  await page.locator('#menus [data-m="Edit"]').click();
  await menuLine(page, 'Paste').click();
  await holds('a second paste', 5);
  ids = await idsOf(page);
  const second = ids[ids.length - 1];
  await selected('a second paste', [second]);
  await is('a second paste', second, { x: 292, y: 132, width: 60, height: 40, rotation: 0 });
  await undo('Paste stroke');
  await holds('Undo of a paste', 4);

  /* ---- cut: gone from the document, and pasted where it was, a step beside ---- */
  await click(...EMPTY);
  await click(450, 120);
  await selected('a click on the pencil', [c]);
  await page.locator('#menus [data-m="Edit"]').click();
  await menuLine(page, 'Cut').click();
  await holds('a cut', 3);
  await selected('a cut', []);
  if (read) {
    await shows('the line of what was cut', async () => lineOf(await read(), c), undefined, 1000);
  }
  await surface.focus();
  await page.keyboard.press('Control+v');
  await holds('a paste of what was cut', 4);
  ids = await idsOf(page);
  await is('a paste of what was cut', ids[ids.length - 1], { x: 436, y: 116, width: 60, height: 40, rotation: 0 });
  await undo('Paste stroke');
  await undo('Cut stroke');
  await holds('Undo of a cut', 4);
  await is('Undo of a cut', c, { x: 420, y: 100, width: 60, height: 40, rotation: 0 });

  /* ---- duplicated in one step ---- */
  await click(...EMPTY);
  await click(450, 120);
  await selected('a click on the pencil', [c]);
  await page.keyboard.press('Control+d');
  await holds('a duplication', 5);
  ids = await idsOf(page);
  const twin = ids[ids.length - 1];
  await selected('a duplication', [twin]);
  await is('a duplication', twin, { x: 436, y: 116, width: 60, height: 40, rotation: 0 });
  await undo('Duplicate stroke');
  await holds('Undo of a duplication', 4);

  /* ---- the order: to the front and to the back, a step forward and backward, from the menu and by keys ---- */
  const lying = (what, expected) => shows(`how the objects lie after ${what}`, () => idsOf(page), expected);
  await lying('all that went before', [a, b, c, pasted]);
  await click(...EMPTY);
  before = await text();
  /* the menu of a selection, on an object that is not selected: it is selected first */
  await click(225, 180, undefined, 'right');
  await selected('the right button on the first stroke', [a]);
  for (const label of [
    'Cut',
    'Copy',
    'Paste',
    'Duplicate',
    'Bring to Front',
    'Bring Forward',
    'Send Backward',
    'Send to Back',
    'Delete',
  ]) {
    if (!(await menuLine(page, label).count())) {
      fail(`the menu of a selection has no "${label}"`);
    }
  }
  await menuLine(page, 'Bring to Front').click();
  await lying('Bring to Front', [b, c, pasted, a]);
  if (read) {
    const highest = Math.max(...linesOf(before).map(one => numberOf(one, 'order')));
    await filed('Bring to Front', a, { order: highest + 1 }, before);
  }
  await selected('Bring to Front', [a]);
  await surface.focus();
  await page.keyboard.press('Control+ArrowDown');
  await lying('a step backward', [b, c, a, pasted]);
  await page.keyboard.press('Control+Shift+ArrowDown');
  await lying('Send to Back', [a, b, c, pasted]);
  await page.keyboard.press('Control+ArrowUp');
  await lying('a step forward', [b, a, c, pasted]);
  if (read) {
    /* a step swaps the numbers of the two: their two lines differ from before it, and no other */
    const now = await read();
    const numbers = Object.fromEntries(linesOf(now).map(line => [idOf(line), numberOf(line, 'order')]));
    if (!(numbers[b] < numbers[a] && numbers[a] < numbers[c] && numbers[c] < numbers[pasted])) {
      fail(`the numbers of the file after a step forward are ${JSON.stringify(numbers)}`);
    }
  }
  await undo('Bring forward');
  await lying('Undo of a step forward', [a, b, c, pasted]);
  await page.keyboard.press('Control+Shift+ArrowUp');
  await lying('to the front by its key', [b, c, pasted, a]);
  /* what is at the front brought to the front is no step of the history */
  const label = async () => {
    await page.locator('#menus [data-m="Edit"]').click();
    const said = await menuLine(page, 'Undo').getAttribute('title');
    await page.keyboard.press('Escape');
    return said;
  };
  const was = await label();
  await surface.focus();
  await page.keyboard.press('Control+Shift+ArrowUp');
  await page.waitForTimeout(200);
  if ((await label()) !== was) {
    fail('what is at the front brought to the front is a step of the history');
  }
  /* several are brought to the front together, and keep their order among themselves (FR-043) */
  await click(262, 101);
  await click(450, 120, 'Shift');
  await selected('a click and Shift and a click', [b, c]);
  await page.keyboard.press('Control+Shift+ArrowUp');
  await lying('two brought to the front', [pasted, a, b, c]);
  await undo('Bring to front');
  await lying('Undo of two brought to the front', [b, c, pasted, a]);

  /* ---- the Edit menu has the commands for what is selected, each with its key; Delete takes it out ---- */
  await page.locator('#menus [data-m="Edit"]').click();
  for (const [name, key] of [
    ['Cut', 'Ctrl+X'],
    ['Copy', 'Ctrl+C'],
    ['Paste', 'Ctrl+V'],
    ['Duplicate', 'Ctrl+D'],
    ['Select All', 'Ctrl+A'],
  ]) {
    const line = menuLine(page, name);
    if (!(await line.count())) {
      fail(`the Edit menu has no "${name}" for a drawing`);
    }
    if (await line.evaluate(item => item.classList.contains('dis'))) {
      fail(`"${name}" is not offered for a selection`);
    }
    if ((await line.locator('kbd').textContent()) !== key) {
      fail(`"${name}" does not show the key ${key}`);
    }
  }
  await menuLine(page, 'Select All').click();
  await selected('Select All of the Edit menu', [a, b, c, pasted]);
  await click(...EMPTY);
  await selected('a click on the empty surface', []);
  await page.locator('#menus [data-m="Edit"]').click();
  for (const name of ['Cut', 'Copy', 'Duplicate']) {
    if (!(await menuLine(page, name).evaluate(item => item.classList.contains('dis')))) {
      fail(`"${name}" is offered with nothing selected`);
    }
  }
  if (await menuLine(page, 'Paste').evaluate(item => item.classList.contains('dis'))) {
    fail('Paste is not offered with something copied');
  }
  await page.keyboard.press('Escape');
  /* the marker where its copy does not lie over it: at its start */
  await click(262, 101);
  await selected('a click on the start of the marker', [b]);
  before = await text();
  await page.keyboard.press('Delete');
  await holds('Delete', 3);
  await selected('Delete', []);
  if (read) {
    await shows('the line of what was deleted', async () => lineOf(await read(), b), undefined, 1000);
    if (linesOf(await read()).length !== linesOf(before).length - 1) {
      fail('a deletion is not one line less');
    }
  }
  await undo('Delete stroke');
  await holds('Undo of Delete', 4);
  await lying('Undo of Delete', [b, c, pasted, a]);
  await once('selecting, moving, scaling, turning, copying and ordering');

  /* ---- pasted into another document: in the middle of what is in sight, and a step further the second time ---- */
  if (another && back) {
    await click(262, 101);
    await selected('a click on the start of the marker', [b]);
    await page.keyboard.press('Control+c');
    await another();
    if (await objectsOf(page)) {
      fail('the other document holds something');
    }
    await tool.locator('#sc-surface').focus();
    await page.keyboard.press('Control+v');
    await holds('a paste into another document', 1);
    const room = await roomOf(page);
    const view = await viewOf(page);
    const [midX, midY] = [(room.width / 2 - view.x) / view.k, (room.height / 2 - view.y) / view.k];
    const [there] = await drawnOf(page);
    if (!near(there.x + 30, midX, 0.2) || !near(there.y + 20, midY, 0.2)) {
      fail(`what is pasted into another document is at ${there.x}, ${there.y}, with ${midX}, ${midY} the middle`);
    }
    if (there.pen !== 'marker' || there.colour !== 'var(--red)' || there.id === b) {
      fail(`the copy in another document is ${JSON.stringify(there)}`);
    }
    await selected('a paste into another document', [there.id]);
    await page.keyboard.press('Control+v');
    await holds('a second paste into another document', 2);
    const further = (await drawnOf(page))[1];
    if (!near(further.x, there.x + 16, 0.2) || !near(further.y, there.y + 16, 0.2)) {
      fail(`the second paste into another document is at ${further.x}, ${further.y}`);
    }
    await undo('Paste stroke');
    await undo('Paste stroke');
    await holds('Undo of both', 0);
    await back();
    await lying('coming back', [b, c, pasted, a]);
  }

  /* ---- the order is the file's: it is so after the page is loaded again ---- */
  if (again) {
    await again();
    await lying('the page was loaded again', [b, c, pasted, a]);
    await is('the page was loaded again', a, { x: 150, y: 130, width: 150, height: 100, rotation: 90 });
  }
}

/* A document that cannot be changed is selected in and nothing more: Select All selects what it holds, in a frame
   without handles; no key of the Edit menu and no arrow changes it; and Copy is offered, where Cut, Paste and Duplicate
   say why they are not. */
export async function selectsOnly(page, { read } = {}) {
  const tool = page.locator('#doc .tool');
  const surface = tool.locator('#sc-surface');
  const before = read ? await read() : '';
  const count = await objectsOf(page);
  await surface.focus();
  await page.keyboard.press('Control+a');
  await shows('how many objects Select All selects', async () => (await selectedOf(page)).length, count);
  if (await tool.locator('#sc-frame [data-handle]').count()) {
    fail('the frame of a document that cannot be changed has handles');
  }
  const were = await idsOf(page);
  for (const key of ['Delete', 'Control+x', 'Control+d', 'Control+v', 'ArrowRight', 'Control+ArrowUp']) {
    await page.keyboard.press(key);
  }
  await page.waitForTimeout(300);
  if (!same(await idsOf(page), were)) {
    fail('a key changed a document that cannot be changed');
  }
  if ((await selectedOf(page)).length !== count) {
    fail('a key changed what is selected in a document that cannot be changed');
  }
  if (read && (await read()) !== before) {
    fail('a key wrote the file of a document that cannot be changed');
  }
  await page.locator('#menus [data-m="Edit"]').click();
  for (const name of ['Cut', 'Paste', 'Duplicate']) {
    if (!(await menuLine(page, name).evaluate(item => item.classList.contains('dis')))) {
      fail(`"${name}" is offered on a document that cannot be changed`);
    }
  }
  for (const name of ['Copy', 'Select All']) {
    if (await menuLine(page, name).evaluate(item => item.classList.contains('dis'))) {
      fail(`"${name}" is not offered on a document that cannot be changed`);
    }
  }
  await page.keyboard.press('Escape');
  await surface.focus();
  await page.keyboard.press('Escape');
  await shows('what is selected after Escape', () => selectedOf(page), []);
}
