/* The two erasers of a Scribbles document (spec 100, user story 2, step 6), on a document that is open in the page
   and holds nothing. The online version and a clone make the same gestures, so they are written once: strokes are drawn
   with the pen, three of them through one place, beside a shape and a line; the stroke eraser takes every stroke its
   circle came over, as a whole, and shows which it will take while it is dragged; the area eraser takes what is under
   its circle, which is as large as the Properties and the keys [ and ] say, also in the middle of a drag, and leaves
   the parts of a stroke as strokes of their own; neither takes a shape or a line; a drag is one "Erase" of the
   history, and a drag that is given up or that took nothing is none. Where the document is a file, read gives what
   the file holds: a stroke that is taken is its line gone, a stroke that is cut is its own line changed, and each
   further part of it is one line added at the end. */
import { quiet } from './page.mjs';
import {
  allOf,
  chooseWay,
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

/* the strokes the walk draws, each straight, as places of the drawing that are in sight in the smallest window a walk
   is made in: three through the place 200, 100 and one away from every other */
const ACROSS = [
  [60, 100],
  [460, 100],
];
const DOWN = [
  [200, 40],
  [200, 340],
];
const SLANTED = [
  [140, 40],
  [260, 160],
];
const AWAY = [
  [60, 360],
  [300, 360],
];
/* where the shape is let go, and where the line that is on no shape is drawn */
const SHAPE = [430, 250];
const LOOSE = [
  [340, 330],
  [520, 350],
];
const SIZES = ['8', '16', '24', '40', '64', '96'];

/* Walks erasing on a scribble: what is drawn is erased again, and Undo brings it back. */
export async function erases(page, { read } = {}) {
  const tool = page.locator('#doc .tool');
  const sc = tool.locator('#sc');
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
  /* drags the mouse over places of the drawing; meanwhile is called before the button is let go, and between is
     called with the number of the place the pointer has reached */
  const pull = async (places, { meanwhile, between } = {}) => {
    await page.mouse.move(...(await at(...places[0])));
    await page.mouse.down();
    for (const [index, place] of places.slice(1).entries()) {
      await page.mouse.move(...(await at(...place)), { steps: 6 });
      await between?.(index + 1);
    }
    await meanwhile?.();
    await page.mouse.up();
  };
  const holds = (what, count) =>
    shows(`how many objects the document holds after ${what}`, () => objectsOf(page), count);
  const settled = what =>
    shows(`how many strokes wait to be written after ${what}`, () => sc.getAttribute('data-waiting'), '0');
  /* what is drawn, from the one under all to the one over all: its id, its type and its box, in units of the drawing */
  const drawn = async () => {
    const [view, room] = [await viewOf(page), await roomOf(page)];
    const boxes = await allOf(page, '#sc-plane [data-el]', list =>
      list.map(element => {
        const box = (
          element.matches('path') ? element : (element.querySelector('path') ?? element)
        ).getBoundingClientRect();
        return {
          id: element.dataset.el,
          type: element.dataset.type,
          width: Number(element.getAttribute('stroke-width')),
          box: [box.left, box.top, box.right, box.bottom],
        };
      }),
    );
    return boxes.map(({ box, ...rest }) => ({
      ...rest,
      box: [
        (box[0] - room.x - view.x) / view.k,
        (box[1] - room.y - view.y) / view.k,
        (box[2] - room.x - view.x) / view.k,
        (box[3] - room.y - view.y) / view.k,
      ],
    }));
  };
  const strokes = async () => (await drawn()).filter(each => each.type === 'stroke');
  const idsOf = async type => (await drawn()).filter(each => !type || each.type === type).map(each => each.id);
  /* the ends of a stroke that lies across or down, as the middle of its line: the box is half its width wider */
  const span = ({ box, width }, down) =>
    (down ? [box[1], box[3]] : [box[0], box[2]]).map((edge, index) => edge + (index ? -1 : 1) * (width / 2));
  const spans = async (what, id, down, expected) =>
    shows(
      `where the stroke lies after ${what}, expected at ${expected}`,
      async () => {
        const stroke = (await strokes()).find(each => each.id === id);
        return stroke ? span(stroke, down).map(Math.round) : null;
      },
      now => !!now && near(now[0], expected[0], 3) && near(now[1], expected[1], 3),
    );
  const ring = () =>
    tool.locator('#sc-eraser').evaluateAll(list =>
      list.map(circle => ({
        size: circle.dataset.size,
        x: Number(circle.getAttribute('cx')),
        y: Number(circle.getAttribute('cy')),
        r: Number(circle.getAttribute('r')),
        shown: circle.getAttribute('display') !== 'none',
      })),
    );
  /* the circle is one, of a size, with its middle at a place of the drawing, as wide as the size is on the screen */
  const circled = (what, size, x, y) =>
    shows(
      `the circle ${what}, expected ${size} across at ${x}, ${y}`,
      ring,
      now =>
        now.length === 1 &&
        now[0].size === String(size) &&
        now[0].shown &&
        near(now[0].x, x, 0.6) &&
        near(now[0].y, y, 0.6) &&
        near(now[0].r, size / 2, 0.05),
    );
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
  /* the lines of the file once it has as many as the document holds objects, within a second of the gesture */
  const filed = async (what, count) =>
    read
      ? shows(
          `the lines of the file after ${what}`,
          async () => linesOf(await read()),
          lines => lines.length === count,
          1000,
        )
      : [];
  const lineOf = (lines, id) => lines.find(line => idOf(line) === id);
  const pointer = () => page.locator('#sc-surface').evaluate(surface => getComputedStyle(surface).cursor);
  const rows = () =>
    page
      .locator('[data-panel="properties"] .pr')
      .evaluateAll(list => list.map(row => row.firstElementChild.textContent.trim()));

  /* ---- four strokes with the pen, a shape from the Toolbox and a line that is on no shape ---- */
  await chooseWay(page, 'pen');
  const ids = [];
  for (const [index, places] of [ACROSS, DOWN, SLANTED, AWAY].entries()) {
    await pull(places);
    await holds(`stroke ${index + 1} is drawn`, index + 1);
    await settled(`stroke ${index + 1} is drawn`);
    ids.push((await idsOf('stroke'))[index]);
  }
  const [across, down, slanted, away] = ids;
  await panel(page, 'toolbox');
  /* once the storage wrote the strokes, as a Toolbox that is drawn again lets go of a drag */
  await quiet(page);
  await page.locator('#tx-q').fill('Rectangle');
  const entry = page.locator('#toolbox [data-entry="shape:basic/rectangle"]');
  await entry.scrollIntoViewIfNeeded();
  const from = await entry.boundingBox();
  if (!from) {
    fail('the search for "Rectangle" does not show the rectangle');
  }
  await page.mouse.move(from.x + 40, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y + from.height / 2 + 12, { steps: 3 });
  await page.mouse.move(...(await at(...SHAPE)), { steps: 4 });
  await page.mouse.up();
  await holds('a shape is dropped', 5);
  await page.locator('#tx-q').fill('');
  const [shape] = await idsOf('shape');
  await chooseWay(page, 'line:straight');
  await pull(LOOSE);
  await holds('a line is drawn', 6);
  await settled('a line is drawn');
  const [line] = await idsOf('line');
  const all = [across, down, slanted, away, shape, line];
  if (!same(await idsOf(), all)) {
    fail(`what is drawn before anything is erased is ${JSON.stringify(await idsOf())}`);
  }
  await spans('it is drawn', across, false, [60, 460]);
  await spans('it is drawn', down, true, [40, 340]);
  await spans('it is drawn', away, false, [60, 300]);
  let lines = await filed('everything is drawn', 6);
  const drew = await text();

  /* ---- the erasers are two ways of the Toolbox, after the pens (FR-025) ---- */
  await panel(page, 'toolbox');
  const titles = Object.fromEntries(
    await page.locator('#toolbox [data-way]').evaluateAll(list => list.map(way => [way.dataset.way, way.title])),
  );
  if (titles.eraser !== 'Stroke eraser (E). Drag over strokes to take out each one it touches, as a whole') {
    fail(`the stroke eraser says: ${titles.eraser}`);
  }
  if (
    titles['area-eraser'] !==
    'Area eraser. Drag over strokes to rub out what is under the circle; [ and ] make the circle smaller and larger'
  ) {
    fail(`the area eraser says: ${titles['area-eraser']}`);
  }

  /* ---- the stroke eraser, by its key: its circle follows the pointer and it has nothing to choose ---- */
  await tool.locator('#sc-surface').focus();
  await page.mouse.move(...(await at(185, 115)));
  await page.keyboard.press('e');
  await shows('the way after E', () => wayOf(page), 'eraser');
  await shows(
    'the way the Toolbox marks after E',
    () => page.locator('#toolbox [data-way="eraser"]').getAttribute('aria-pressed'),
    'true',
  );
  if ((await pointer()) !== 'none') {
    fail(`the pointer of an eraser is ${await pointer()}`);
  }
  await page.mouse.move(...(await at(186, 115)));
  await circled('of the stroke eraser', 8, 186, 115);
  /* with the stroke eraser the Properties show the document, as with Select: it has no size to choose */
  await panel(page, 'properties');
  if ((await page.locator('[data-panel="properties"] [data-f="Size"]').count()) !== 0) {
    fail('the stroke eraser has a size to choose');
  }
  await tool.locator('#sc-surface').focus();
  await page.keyboard.press(']');
  await shows('the circle of the stroke eraser after ]', async () => (await ring())[0]?.size, '8');
  /* a click beside every stroke takes nothing and is no command */
  await page.mouse.click(...(await at(185, 115)));
  if ((await objectsOf(page)) !== 6 || (await sc.getAttribute('data-erasing')) !== null) {
    fail('a click with the stroke eraser beside every stroke took something');
  }

  /* ---- a drag over three strokes takes each as a whole; while it is dragged they show faint (FR-026) ---- */
  await pull(
    [
      [185, 115],
      [215, 85],
    ],
    {
      meanwhile: async () => {
        await shows(
          'how many strokes the eraser came over, while it is dragged',
          () => sc.getAttribute('data-rubbed'),
          '3',
        );
        /* which it will take is said by how they show: a stroke the circle came over is faint, and no other object */
        const opacity = await page
          .locator('#sc-plane [data-el]')
          .evaluateAll(list => list.map(element => [element.dataset.el, Number(getComputedStyle(element).opacity)]));
        for (const [id, shown] of opacity) {
          if ([across, down, slanted].includes(id) ? !(shown < 0.5) : shown !== 1) {
            fail(`while the stroke eraser is dragged the objects show with the opacities ${JSON.stringify(opacity)}`);
          }
        }
        /* the document is as it was until the button is let go */
        if ((await objectsOf(page)) !== 6) {
          fail('a stroke is taken out of the document before the pointer is let go');
        }
        if (!same(await idsOf(), all)) {
          fail('a stroke the eraser came over is not drawn while it is dragged');
        }
        if (read && (await read()) !== drew) {
          fail('the file is another before the pointer is let go');
        }
      },
    },
  );
  await holds('a drag with the stroke eraser', 3);
  await settled('a drag with the stroke eraser');
  await shows('what is drawn after a drag with the stroke eraser', () => idsOf(), [away, shape, line]);
  await shows('that nothing is being erased once the pointer is let go', () => sc.getAttribute('data-erasing'), null);
  if (await tool.locator('#sc-faint').count()) {
    fail('a stroke shows faint once the pointer is let go');
  }
  await shows('the way after a drag with the stroke eraser', () => wayOf(page), 'eraser');
  lines = await filed('a drag with the stroke eraser', 3);
  if (
    read &&
    !same(
      lines,
      linesOf(drew).filter(each => [away, shape, line].includes(idOf(each))),
    )
  ) {
    fail('a drag with the stroke eraser changed a line of the file that it did not take');
  }
  /* one drag is one command */
  await undo('Erase');
  await holds('Undo of a drag with the stroke eraser', 6);
  await shows('what is drawn after Undo', () => idsOf(), all);
  if (read) {
    await shows('the file after Undo of a drag with the stroke eraser', read, drew, 1000);
  }
  await redo('Erase');
  await holds('Redo of a drag with the stroke eraser', 3);
  /* a shape and a line are not strokes: a drag over them takes nothing, and is no command (FR-027) */
  await pull([
    [350, 250],
    [400, 250],
    [430, 300],
    [430, 345],
  ]);
  await page.waitForTimeout(250);
  if (!same(await idsOf(), [away, shape, line])) {
    fail('the stroke eraser took a shape or a line');
  }
  await undo('Erase');
  await holds('Undo after a drag that took nothing: the drag before it is taken back', 6);
  if (read) {
    await shows('the file after a drag over a shape and a line, and Undo', read, drew, 1000);
  }

  /* ---- the area eraser, from the Toolbox: the Properties show how large its circle is (FR-025) ---- */
  await panel(page, 'toolbox');
  await page.locator('#toolbox [data-way="area-eraser"]').scrollIntoViewIfNeeded();
  await chooseWay(page, 'area-eraser');
  await panel(page, 'properties');
  await shows(
    'the sheet of the Properties with the area eraser chosen',
    () => sheetOf(page),
    'Area eraser Erases next',
  );
  if (!same(await rows(), ['Size'])) {
    fail(`the sheet of the area eraser has the rows ${JSON.stringify(await rows())}`);
  }
  const sizes = await field(page, 'Size').evaluate(list =>
    [...list.options].map(option => [option.value, option.textContent]),
  );
  if (
    !same(
      sizes,
      SIZES.map(size => [size, `${size} px`]),
    )
  ) {
    fail(`the sizes of the area eraser are ${JSON.stringify(sizes)}`);
  }
  await shows('the size of the area eraser at first', () => field(page, 'Size').inputValue(), '24');
  await page.mouse.move(...(await at(300, 300)));
  await page.mouse.move(...(await at(301, 300)));
  if ((await pointer()) !== 'none') {
    fail(`the pointer of the area eraser is ${await pointer()}`);
  }
  await circled('of the area eraser', 24, 301, 300);
  /* the circle shows where the pointer is over the surface alone */
  const room = await roomOf(page);
  await page.mouse.move(room.x + room.width / 2, room.y - 12);
  await shows(
    'whether the circle shows with the pointer beside the surface',
    async () => (await ring())[0]?.shown,
    false,
  );
  await page.mouse.move(...(await at(301, 300)));
  /* [ and ] make the circle a size smaller and larger, and the Properties say it */
  await tool.locator('#sc-surface').focus();
  await page.keyboard.press('[');
  await shows('the size after [', () => field(page, 'Size').inputValue(), '16');
  await circled('after [', 16, 301, 300);
  await page.keyboard.press('[');
  await page.keyboard.press('[');
  await shows('the size after [ at the smallest', () => field(page, 'Size').inputValue(), '8');
  await page.keyboard.press(']');
  await shows('the size after ]', () => field(page, 'Size').inputValue(), '16');
  await field(page, 'Size').selectOption('8');
  await shows('the circle after the smallest size is chosen', async () => (await ring())[0]?.size, '8');
  if ((await objectsOf(page)) !== 6 || (read && (await read()) !== drew)) {
    fail('how large the area eraser is changed the document');
  }

  /* ---- the smallest circle over the end of a stroke: the stroke is shorter, and still one (FR-026) ---- */
  await pull([
    [299, 338],
    [299, 378],
  ]);
  await spans('its end is erased', away, false, [60, 294]);
  await settled('the end of a stroke is erased');
  if ((await objectsOf(page)) !== 6 || !same(await idsOf(), all)) {
    fail(`a stroke whose end is erased is more than one object: ${JSON.stringify(await idsOf())}`);
  }
  let before = drew;
  if (read) {
    await shows(
      'the line of a stroke in the file once its end is erased',
      async () => lineOf(linesOf(await read()), away) !== lineOf(linesOf(before), away),
      true,
      1000,
    );
    const now = linesOf(await read());
    if (now.length !== 6 || now.filter((each, index) => each !== linesOf(before)[index]).length !== 1) {
      fail('a stroke whose end is erased is not one changed line of the file');
    }
    if (!/type: stroke, order: 4, x: 60, /.test(lineOf(now, away))) {
      fail(`the line of the stroke is: ${lineOf(now, away)}`);
    }
  }
  await undo('Erase');
  await spans('Undo of its end', away, false, [60, 300]);
  if (read) {
    await shows('the file after Undo of an erased end', read, drew, 1000);
  }
  await redo('Erase');
  await spans('Redo of its end', away, false, [60, 294]);

  /* ---- one drag cuts a stroke in two places, the second with a larger circle: three strokes (FR-026) ---- */
  before = await text();
  await pull(
    [
      [400, 70],
      [400, 130],
      [340, 130],
      [340, 70],
    ],
    {
      between: async reached => {
        if (reached !== 1) {
          return;
        }
        /* what is erased shows as it will be, while the document is as it was */
        await shows('how many objects are drawn while a stroke is cut', async () => (await idsOf()).length, 7);
        if ((await sc.getAttribute('data-erasing')) === null) {
          fail('the surface does not say that it is erasing');
        }
        if ((await objectsOf(page)) !== 6) {
          fail('a stroke is cut in the document before the pointer is let go');
        }
        /* ] three times, with the button down: the circle is 40 across from here on */
        for (const size of ['16', '24', '40']) {
          await page.keyboard.press(']');
          await shows('the circle after ] in the middle of a drag', async () => (await ring())[0]?.size, size);
        }
      },
      meanwhile: async () => {
        await shows('how many objects are drawn while a stroke is cut twice', async () => (await idsOf()).length, 8);
        if (read && (await read()) !== before) {
          fail('the file is another before the pointer is let go');
        }
      },
    },
  );
  await holds('a stroke is cut in two places', 8);
  await settled('a stroke is cut in two places');
  await shows('that nothing is being erased once the pointer is let go', () => sc.getAttribute('data-erasing'), null);
  /* the first part is the stroke it was, and the further parts are strokes of their own that lie where it lies among
     the others: under everything that was over it */
  let now = await idsOf();
  const fresh = now.filter(id => !all.includes(id));
  if (
    fresh.length !== 2 ||
    !same(
      now.filter(id => all.includes(id)),
      all,
    ) ||
    !same([...now.slice(0, 3)].sort(), [across, ...fresh].sort())
  ) {
    fail(`the parts of a stroke that was cut are drawn as ${JSON.stringify(now)}, after ${JSON.stringify(all)}`);
  }
  const lies = Object.fromEntries((await strokes()).map(each => [each.id, each.box[0]]));
  const [second, third] = [...fresh].sort((one, other) => lies[one] - lies[other]);
  await spans('it is cut in two places', across, false, [60, 319]);
  await spans('it is cut in two places', second, false, [361, 395]);
  await spans('it is cut in two places', third, false, [405, 460]);
  if (new Set((await strokes()).map(each => each.type)).size !== 1) {
    fail('a part of a stroke is no stroke');
  }
  await shows(
    'the size the Properties say after ] in a drag',
    async () => {
      await panel(page, 'properties');
      return field(page, 'Size').inputValue();
    },
    '40',
  );
  if (read) {
    lines = await filed('a stroke is cut in two places', 8);
    const were = linesOf(before);
    /* the further parts are the last lines of the file, in the order they were cut off: the one of the first cut
       before the one of the second */
    if (!same(lines.slice(0, 6).map(idOf), were.map(idOf)) || !same(lines.slice(6).map(idOf), [third, second])) {
      fail(`the further parts of a stroke are not the last lines of the file: ${JSON.stringify(lines.map(idOf))}`);
    }
    if (
      lines.slice(0, 6).filter((each, index) => each !== were[index]).length !== 1 ||
      lineOf(lines, across) === lineOf(were, across)
    ) {
      fail('a stroke that is cut is not one changed line of the file beside the added ones');
    }
    /* a part says the place in the order its stroke has */
    for (const id of [second, third]) {
      if (
        !new RegExp(
          `^  - \\{ id: ${id}, type: stroke, order: 1, x: [\\d.]+, y: [\\d.]+, width: [\\d.]+, height: [\\d.]+, points: \\[`,
        ).test(lineOf(lines, id))
      ) {
        fail(`the line of a part of a stroke is: ${lineOf(lines, id)}`);
      }
    }
  }
  await undo('Erase');
  await holds('Undo of a cut in two places', 6);
  await spans('Undo of the cuts', across, false, [60, 460]);
  if (read) {
    await shows('the file after Undo of a cut in two places', read, before, 1000);
  }
  await redo('Erase');
  await holds('Redo of a cut in two places', 8);
  now = await idsOf();
  if (now.length !== 8 || !fresh.every(id => now.includes(id))) {
    fail(`what is drawn after Redo of a cut is ${JSON.stringify(now)}`);
  }
  await spans('Redo of the cuts', second, false, [361, 395]);

  /* ---- the largest circle through the middle of a stroke: two strokes (FR-026) ---- */
  await field(page, 'Size').selectOption('96');
  before = await text();
  await pull([
    [120, 260],
    [280, 260],
  ]);
  await holds('a stroke is cut through its middle', 9);
  await settled('a stroke is cut through its middle');
  now = await idsOf();
  const [lower] = now.filter(id => !all.includes(id) && !fresh.includes(id));
  if (now.length !== 9 || Math.abs(now.indexOf(down) - now.indexOf(lower)) !== 1) {
    fail(`the parts of a stroke that was cut through its middle are drawn as ${JSON.stringify(now)}`);
  }
  await spans('it is cut through its middle', down, true, [40, 211]);
  await spans('it is cut through its middle', lower, true, [309, 340]);
  if (read) {
    lines = await filed('a stroke is cut through its middle', 9);
    const were = linesOf(before);
    if (
      lines.slice(0, 8).filter((each, index) => each !== were[index]).length !== 1 ||
      lineOf(lines, down) === lineOf(were, down) ||
      idOf(lines[8]) !== lower
    ) {
      fail('a stroke that is cut through its middle is not one changed line and one added line of the file');
    }
  }

  /* ---- a shape and a line stay under the largest circle, and such a drag is no command (FR-027) ---- */
  const kept = await text();
  await pull([
    [430, 200],
    [430, 300],
    [430, 345],
  ]);
  await page.waitForTimeout(250);
  if ((await objectsOf(page)) !== 9 || !same(await idsOf(), now)) {
    fail('the area eraser took of a shape or a line');
  }
  if ((await sc.getAttribute('data-erasing')) !== null) {
    fail('a drag that took nothing leaves the surface erasing');
  }
  if (read && (await read()) !== kept) {
    fail('a drag of the area eraser over a shape and a line changed the file');
  }
  await undo('Erase');
  await holds('Undo after a drag that took nothing: the cut before it is taken back', 8);
  await spans('Undo of the cut through its middle', down, true, [40, 340]);
  await redo('Erase');
  await holds('Redo of the cut through its middle', 9);

  /* ---- a drag that is given up with Escape erases nothing ---- */
  await field(page, 'Size').selectOption('24');
  await pull(
    [
      [240, 170],
      [240, 125],
    ],
    {
      meanwhile: async () => {
        await shows(
          'how many objects are drawn while the slanted stroke is cut',
          async () => (await idsOf()).length,
          10,
        );
        await page.keyboard.press('Escape');
        await shows('how many objects are drawn after Escape', async () => (await idsOf()).length, 9);
        await shows('that nothing is being erased after Escape', () => sc.getAttribute('data-erasing'), null);
      },
    },
  );
  await page.waitForTimeout(250);
  if ((await objectsOf(page)) !== 9 || (read && (await read()) !== kept)) {
    fail('a drag with the area eraser that was given up erased something');
  }
  await shows('the way after Escape in a drag', () => wayOf(page), 'area-eraser');

  /* ---- a stroke that is wholly under the circle is gone, as a whole ---- */
  await pull([
    [66, 360],
    [290, 360],
  ]);
  await holds('a stroke is erased wholly', 8);
  await settled('a stroke is erased wholly');
  now = await idsOf();
  if (now.includes(away) || now.length !== 8) {
    fail(`what is drawn after a stroke is erased wholly is ${JSON.stringify(now)}`);
  }
  if (read) {
    lines = await filed('a stroke is erased wholly', 8);
    if (
      !same(
        lines,
        linesOf(kept).filter(each => idOf(each) !== away),
      )
    ) {
      fail('a stroke that is erased wholly is not one line less of the file and nothing else');
    }
  }
  await undo('Erase');
  await holds('Undo of a stroke that was erased wholly', 9);
  if (read) {
    await shows('the file after Undo of a stroke that was erased wholly', read, kept, 1000);
  }

  /* ---- with another way there is no circle ---- */
  await tool.locator('#sc-surface').focus();
  await page.keyboard.press('v');
  await shows('the way after V', () => wayOf(page), 'select');
  await shows('how many circles there are with Select', async () => (await ring()).length, 0);
  if ((await pointer()) !== 'default') {
    fail(`the pointer of Select after an eraser is ${await pointer()}`);
  }

  await once('the erasers');
  const errors = await page.locator('.toast.err').count();
  if (errors) {
    fail(`an error was said: ${await page.locator('.toast.err').allInnerTexts()}`);
  }
}
