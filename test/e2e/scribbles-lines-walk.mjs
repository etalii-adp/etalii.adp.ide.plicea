/* The connection lines of a Scribbles document (spec 100, user story 2, step 5), made on a document that is open in
   the page and holds nothing. The online version and a clone make the same gestures, so they are written once: a line of
   every route is drawn between shapes, with the anchor points of the shape under the pointer showing and each end on
   the one that is nearest, or loose beside every shape; a line is drawn with what the Properties say it is drawn with
   next; every type of begin and end, the size, the stroke type, the colour and the route are changed afterwards, for
   one line and for two at once; a shape is moved, turned and scaled with its lines following; an end is dragged loose
   and onto another anchor point, and the bend of a curve is dragged; a shape is deleted, whose line stays with a
   loose end; and a line is copied without its shapes and with them. Where the document is a file, read gives what the
   file holds: a line that is drawn is one added line, and a shape that is moved changes its own line alone. */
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
import { quiet } from './page.mjs';

/* the shapes the lines are drawn between: the primitive, its name, and where the walk lets it go, as a place of the
   drawing that is in sight in the smallest window a walk is made in */
const SHAPES = [
  ['basic/rectangle', 'Rectangle', [90, 70]],
  ['flowchart/decision', 'Decision', [410, 70]],
  ['basic/rectangle', 'Rectangle', [250, 300]],
];
/* where on the box of a shape its anchor points are, as parts of its width and height */
const SIDES = { top: [0.5, 0], right: [1, 0.5], bottom: [0.5, 1], left: [0, 0.5] };
/* a place of the drawing where the walk has nothing */
const EMPTY = [540, 240];
const ENDS = ['none', 'arrow', 'open-arrow', 'triangle', 'dot', 'diamond', 'bar'];
const END_NAMES = ['None', 'Arrow', 'Open arrow', 'Triangle', 'Dot', 'Diamond', 'Bar'];
const tenth = value => Math.round(value * 10) / 10 || 0;

/* the shapes that are drawn, each where the document has it: its box and how far it is turned */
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
        x: Number(x),
        y: Number(y),
        width: round(box.width),
        height: round(box.height),
        rotation: Number(turned ?? 0),
      };
    }),
  );
/* The lines that are drawn, from the one under all to the one over all, each as the page draws it: its route, what
   is at its ends, its look, where its two ends are, and the middle of its line. The line that shows while one is
   drawn is none of them: it has no id yet. */
const drawnLines = page =>
  allOf(page, '#sc-plane [data-el][data-type="line"]', list =>
    list
      .filter(element => element.dataset.el)
      .map(element => {
        const path = element.querySelector('[data-part="route"]');
        const round = value => Math.round(value * 10) / 10;
        const long = path.getTotalLength();
        const tip = which => {
          const mark = element.querySelector(`[data-part="${which}"]`);
          const [, x, y] = /^translate\((-?[\d.]+) (-?[\d.]+)\)/.exec(mark?.getAttribute('transform') ?? '') ?? [];
          if (mark) {
            return [Number(x), Number(y)];
          }
          const at = path.getPointAtLength(which === 'begin' ? 0 : long);
          return [round(at.x), round(at.y)];
        };
        const middle = path.getPointAtLength(long / 2);
        return {
          id: element.dataset.el,
          route: element.dataset.route,
          begin: element.dataset.begin,
          end: element.dataset.end,
          dash: element.dataset.dash,
          colour: element.getAttribute('stroke'),
          size: Number(element.getAttribute('stroke-width')),
          marks: [...element.querySelectorAll('[data-part]')].map(part => part.dataset.part),
          d: path.getAttribute('d'),
          from: tip('begin'),
          to: tip('end'),
          middle: [middle.x, middle.y],
        };
      }),
  );
const selectedOf = async page => {
  const frame = page.locator('#doc .sc-marked');
  return (await frame.count()) ? (await frame.getAttribute('data-marks')).split(' ').filter(Boolean) : [];
};
const lineOf = (text, id) => linesOf(text).find(line => idOf(line) === id);
const entry = (page, primitive) => page.locator(`#toolbox [data-entry="shape:${primitive}"]`);
const rowsOf = page =>
  page
    .locator('[data-panel="properties"] .pr')
    .evaluateAll(list => list.map(row => row.firstElementChild.textContent.trim()));
/* the anchor points that show: the shape they are of, their ids, and the one an end would be on */
const anchorsShown = page =>
  page.locator('#sc-anchors').evaluateAll(list =>
    list.map(group => ({
      of: group.dataset.of,
      ids: [...group.children].map(anchor => anchor.dataset.anchor),
      on: [...group.querySelectorAll('.on')].map(anchor => anchor.dataset.anchor),
    })),
  );

/* Walks drawing lines between objects of a scribble, and how they follow their ends. */
export async function connects(page, { read } = {}) {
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
  const click = async (x, y, held) => {
    if (held) {
      await page.keyboard.down(held);
    }
    await page.mouse.click(...(await at(x, y)));
    if (held) {
      await page.keyboard.up(held);
    }
  };
  const pull = async (from, to, { meanwhile } = {}) => {
    const [fromX, fromY] = await at(...from);
    const [toX, toY] = await at(...to);
    await page.mouse.move(fromX, fromY);
    await page.mouse.down();
    await page.mouse.move((fromX + toX) / 2, (fromY + toY) / 2, { steps: 3 });
    await page.mouse.move(toX, toY, { steps: 3 });
    await meanwhile?.();
    await page.mouse.up();
  };
  /* where a handle is, as a place of the drawing: one of the frame of what is selected, or one of a line */
  const handle = async (name, of = '#sc-frame') => {
    const box = await tool.locator(`${of} [data-handle="${name}"]`).boundingBox();
    if (!box) {
      fail(`there is no handle "${name}"`);
    }
    const [view, room] = [await viewOf(page), await roomOf(page)];
    return [(box.x + box.width / 2 - room.x - view.x) / view.k, (box.y + box.height / 2 - room.y - view.y) / view.k];
  };
  const selected = (what, ids) => shows(`what is selected after ${what}`, () => selectedOf(page), ids);
  const holds = (what, count) =>
    shows(`how many objects the document holds after ${what}`, () => objectsOf(page), count);
  const settled = what =>
    shows(
      `how many lines wait to be written after ${what}`,
      () => tool.locator('#sc').getAttribute('data-waiting'),
      '0',
    );
  const one = async id => (await drawnLines(page)).find(line => line.id === id);
  const shape = async id => (await shapesOf(page)).find(drawn => drawn.id === id);
  /* where an anchor point of a shape is now: at its part of the box, turned about the middle as the shape is */
  const anchorAt = async (id, side) => {
    const { x, y, width, height, rotation } = await shape(id);
    const [px, py] = [x + SIDES[side][0] * width, y + SIDES[side][1] * height];
    const [midX, midY, angle] = [x + width / 2, y + height / 2, (rotation * Math.PI) / 180];
    const [dx, dy] = [px - midX, py - midY];
    return [midX + dx * Math.cos(angle) - dy * Math.sin(angle), midY + dx * Math.sin(angle) + dy * Math.cos(angle)];
  };
  const isAt = (place, expected, by = 0.26) => near(place[0], expected[0], by) && near(place[1], expected[1], by);
  /* an end of a line is where an anchor point of a shape is now */
  const on = async (what, id, end, of, side) => {
    const expected = await anchorAt(of, side);
    await shows(
      `where the ${end} of the line is after ${what}, with the anchor point at ${expected.map(tenth)}`,
      async () => (await one(id))?.[end],
      place => !!place && isAt(place, expected),
    );
  };
  const looks = (what, id, key, expected) =>
    shows(`${key} of the line after ${what}`, async () => (await one(id))?.[key], expected);
  /* a line is clicked in the middle of its line */
  const clickLine = async (id, held) => {
    const line = await one(id);
    if (!line) {
      fail(`the line ${id} is not drawn`);
    }
    await click(...line.middle, held);
  };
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
  /* the line of an object in the file once it is as expected, within a second; no other line is another one */
  const filed = async (what, id, expected, before) => {
    if (!read) {
      return '';
    }
    const now = await shows(
      `the line of the object in the file after ${what}`,
      async () => lineOf(await read(), id) ?? '',
      typeof expected === 'string' ? is => is.includes(expected) : expected,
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
  /* an end as the file says it: on an anchor point of a shape, where that is now */
  const endOn = async (id, side) => {
    const [x, y] = (await anchorAt(id, side)).map(tenth);
    return `{ object: ${id}, anchor: ${side}, x: ${x}, y: ${y} }`;
  };

  /* ---- three shapes, dragged from the Toolbox, to draw lines between ---- */
  const made = [];
  for (const [primitive, name, place] of SHAPES) {
    await panel(page, 'toolbox');
    /* once the storage wrote the shape before, as a Toolbox that is drawn again lets go of a drag */
    await quiet(page);
    await page.locator('#tx-q').fill(name);
    await entry(page, primitive).scrollIntoViewIfNeeded();
    const from = await entry(page, primitive).boundingBox();
    if (!from) {
      fail(`the search for "${name}" does not show ${primitive}`);
    }
    await page.mouse.move(from.x + 40, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 20, from.y + from.height / 2 + 12, { steps: 3 });
    await page.mouse.move(...(await at(...place)), { steps: 4 });
    await page.mouse.up();
    await holds(`${name} is dropped`, made.length + 1);
    const drawn = await shapesOf(page);
    made.push(drawn[drawn.length - 1].id);
  }
  await page.locator('#tx-q').fill('');
  const [a, b, c] = made;

  /* ---- a line is a way of the Toolbox, of each route, and the Properties show what it draws with (FR-020) ---- */
  const offered = await page
    .locator('#toolbox')
    .evaluate(box =>
      [...box.children].map(child =>
        child.matches('.tx-g')
          ? `[${child.textContent.trim()}]`
          : `${child.dataset.way ?? child.dataset.entry ?? child.className}:${child.textContent.trim()}`,
      ),
    );
  const connect = [
    '[Connect]',
    'line:straight:Line',
    'line:curve:Curved line',
    'line:angled:Angled line',
    'line:rounded:Rounded line',
  ];
  const first = offered.indexOf('[Connect]');
  if (!same(offered.slice(first, first + connect.length), connect) || offered[first + connect.length] !== '[Write]') {
    fail(`the Toolbox offers the lines as ${JSON.stringify(offered.slice(0, 14))}`);
  }
  const hint = await page.locator('#toolbox [data-way="line:straight"]').getAttribute('title');
  if (!hint?.startsWith('Line (L). Drag from one shape to another to connect them')) {
    fail(`the line says: ${hint}`);
  }
  await chooseWay(page, 'line:straight');
  const pointer = await page.locator('#sc-surface').evaluate(surface => getComputedStyle(surface).cursor);
  if (pointer !== 'crosshair') {
    fail(`the pointer of a line is ${pointer}`);
  }
  await panel(page, 'properties');
  await shows('the sheet of the Properties with the line chosen', () => sheetOf(page), 'Line Draws next');
  if (!same(await rowsOf(page), ['Begin', 'End', 'Stroke type', 'Size', 'Colour', 'Colour value'])) {
    fail(`the sheet of a line that is drawn next has the rows ${JSON.stringify(await rowsOf(page))}`);
  }
  const choices = label => field(page, label).evaluate(list => [...list.options].map(option => option.textContent));
  if (!same(await choices('Begin'), END_NAMES) || !same(await choices('End'), END_NAMES)) {
    fail(`what is at an end of a line is one of ${JSON.stringify(await choices('End'))}`);
  }
  await shows('the begin a line is drawn with at first', () => field(page, 'Begin').inputValue(), 'none');
  await shows('the end a line is drawn with at first', () => field(page, 'End').inputValue(), 'arrow');

  /* ---- the anchor points of the shape under the pointer show, and a click draws nothing (FR-021) ---- */
  await page.mouse.move(...(await at(100, 60)));
  await shows('the anchor points that show with the pointer over a shape', () => anchorsShown(page), [
    { of: a, ids: ['top', 'right', 'bottom', 'left'], on: [] },
  ]);
  await page.mouse.move(...(await at(...EMPTY)));
  await shows('the anchor points that show with the pointer beside every shape', () => anchorsShown(page), []);
  await click(100, 60);
  await click(...EMPTY);
  if ((await objectsOf(page)) !== 3 || (await tool.locator('#sc').getAttribute('data-waiting')) !== '0') {
    fail('a click with a line as the way drew something');
  }
  /* a line that is given up with Escape is none */
  await pull([140, 75], [300, 180], { meanwhile: () => page.keyboard.press('Escape') });
  if ((await objectsOf(page)) !== 3 || (await tool.locator('#sc-tied').count())) {
    fail('a line that was given up is one');
  }

  /* ---- a straight line between two shapes: each end on the anchor point that is nearest (FR-021) ---- */
  let before = await text();
  await pull([140, 75], [360, 65], {
    meanwhile: async () => {
      /* the line shows as it would be, and the anchor points of the shape it would end on, with the one it is on */
      await shows(
        'that the line shows while it is drawn',
        () => tool.locator('#sc-tied [data-type="line"]').count(),
        1,
      );
      await shows('the anchor points that show while a line is drawn onto a shape', () => anchorsShown(page), [
        { of: b, ids: ['top', 'right', 'bottom', 'left'], on: ['left'] },
      ]);
    },
  });
  await holds('a line is drawn', 4);
  await settled('a line is drawn');
  let drawn = await drawnLines(page);
  const straight = drawn[drawn.length - 1].id;
  await on('a line is drawn', straight, 'from', a, 'right');
  await on('a line is drawn', straight, 'to', b, 'left');
  if (!same(await anchorsShown(page).then(list => list.map(shown => shown.of)), [b])) {
    fail('the anchor points of the shape under the pointer do not show once a line is drawn');
  }
  const line = await one(straight);
  if (
    line.route !== 'straight' ||
    line.begin !== 'none' ||
    line.end !== 'arrow' ||
    line.dash !== 'solid' ||
    line.size !== 2 ||
    line.colour !== 'var(--fg)' ||
    !same(line.marks, ['route', 'end'])
  ) {
    fail(`a line as it is drawn first is ${JSON.stringify(line)}`);
  }
  /* the way stays the line, and nothing is selected: the next line is drawn at once */
  await shows('the way after a line is drawn', () => wayOf(page), 'line:straight');
  await selected('a line is drawn', []);
  if (read) {
    const written = await filed(
      'a line is drawn',
      straight,
      `type: line, order: 4, from: ${await endOn(a, 'right')}, to: ${await endOn(b, 'left')}, end: arrow }`,
      before,
    );
    /* one added line, and no other change */
    const [was, now] = [before.split('\n'), (await read()).split('\n')];
    if (
      now.length !== was.length + 1 ||
      !same(
        now.filter(each => each !== written),
        was,
      )
    ) {
      fail('a line that is drawn is not one added line of the file');
    }
  }

  /* ---- a line of every other route, one of them from a place beside every shape, which is loose there ---- */
  const others = [
    ['line:curve', 'curve', [90, 100], [200, 300], [a, 'bottom'], [c, 'left']],
    ['line:angled', 'angled', [410, 105], [300, 300], [b, 'bottom'], [c, 'right']],
    ['line:rounded', 'rounded', [60, 200], [250, 270], null, [c, 'top']],
  ];
  const routed = {};
  for (const [way, route, from, to, begins, ends] of others) {
    await chooseWay(page, way);
    before = await text();
    const were = await objectsOf(page);
    await pull(from, to);
    await holds(`a line of the route ${route} is drawn`, were + 1);
    await settled(`a line of the route ${route} is drawn`);
    drawn = await drawnLines(page);
    const { id } = drawn[drawn.length - 1];
    routed[route] = id;
    await looks(`a line of the route ${route} is drawn`, id, 'route', route);
    if (begins) {
      await on(`a line of the route ${route} is drawn`, id, 'from', ...begins);
    } else {
      await shows(
        'where the loose end of a line is',
        async () => (await one(id))?.from,
        place => !!place && isAt(place, from),
      );
    }
    await on(`a line of the route ${route} is drawn`, id, 'to', ...ends);
    await filed(
      `a line of the route ${route} is drawn`,
      id,
      `type: line, order: ${were + 1}, route: ${route}, from: ${begins ? await endOn(...begins) : `{ x: ${from[0]}, y: ${from[1]} }`}, to: ${await endOn(...ends)}, end: arrow }`,
      before,
    );
  }
  const { curve, angled, rounded } = routed;
  /* a line at right angles has corners, a curve has one curve, and a rounded one has round corners */
  const paths = Object.fromEntries((await drawnLines(page)).map(each => [each.id, each.d]));
  if (!/^M[^LCQA]+L[^LCQA]+$/.test(paths[straight])) {
    fail(`a straight line is drawn as ${paths[straight]}`);
  }
  if (!/^M[^LCQA]+C[^LCQA]+$/.test(paths[curve])) {
    fail(`a curve is drawn as ${paths[curve]}`);
  }
  if (!/^M[^C]+(L[^C]+){2,}$/.test(paths[angled]) || /[QA]/.test(paths[angled])) {
    fail(`a line at right angles is drawn as ${paths[angled]}`);
  }
  if (!/[QAC]/.test(paths[rounded])) {
    fail(`a line with round corners is drawn as ${paths[rounded]}`);
  }
  /* taken back and done again */
  await undo('Draw line');
  await holds('Undo of a line that was drawn', 6);
  await redo('Draw line');
  await holds('Redo of a line that was drawn', 7);
  await on('Redo of a line that was drawn', rounded, 'to', c, 'top');

  /* ---- the key L, and a line drawn with what the Properties say it is drawn with next (FR-023) ---- */
  await tool.locator('#sc-surface').focus();
  await page.keyboard.press('v');
  await shows('the way after V', () => wayOf(page), 'select');
  await page.keyboard.press('l');
  await shows('the way after L', () => wayOf(page), 'line:straight');
  await panel(page, 'properties');
  await field(page, 'Begin').selectOption('dot');
  await field(page, 'End').selectOption('triangle');
  await field(page, 'Stroke type').selectOption('dashed');
  await field(page, 'Size').selectOption('3');
  await field(page, 'Colour').locator('.sw[data-sw="red"]').click();
  /* ] makes the line a size wider, as it does a pen */
  await tool.locator('#sc-surface').focus();
  await page.keyboard.press(']');
  await shows('the size of the line after ]', () => field(page, 'Size').inputValue(), '4');
  if ((await objectsOf(page)) !== 7) {
    fail('what a line is drawn with next changed the document');
  }
  before = await text();
  await pull([480, 200], [560, 330]);
  await holds('a line is drawn with another look', 8);
  await settled('a line is drawn with another look');
  drawn = await drawnLines(page);
  const loose = drawn[drawn.length - 1];
  if (
    loose.begin !== 'dot' ||
    loose.end !== 'triangle' ||
    loose.dash !== 'dashed' ||
    loose.size !== 4 ||
    loose.colour !== 'var(--red)' ||
    !same(loose.marks, ['route', 'begin', 'end']) ||
    !isAt(loose.from, [480, 200]) ||
    !isAt(loose.to, [560, 330])
  ) {
    fail(`a line drawn with another look is ${JSON.stringify(loose)}`);
  }
  await filed(
    'a line is drawn with another look',
    loose.id,
    'type: line, order: 8, from: { x: 480, y: 200 }, to: { x: 560, y: 330 }, begin: dot, end: triangle, size: 4, dash: dashed, colour: red }',
    before,
  );
  /* the other routes draw with the same: what a line is drawn with is of every route */
  await chooseWay(page, 'line:curve');
  await panel(page, 'properties');
  await shows('the sheet with the curved line chosen', () => sheetOf(page), 'Curved line Draws next');
  await shows('the end the curved line draws with', () => field(page, 'End').inputValue(), 'triangle');

  /* ---- a line that is selected alone has a handle at each end, and the Properties show its look (FR-023) ---- */
  await tool.locator('#sc-surface').focus();
  await page.keyboard.press('v');
  await clickLine(straight);
  await selected('a click on a line', [straight]);
  const handles = () =>
    tool.locator('#sc-ends [data-handle]').evaluateAll(list => list.map(each => each.dataset.handle));
  await shows('the handles of a straight line', handles, ['from', 'to']);
  if (await tool.locator('#sc-frame [data-handle]').count()) {
    fail('a line that is selected alone has handles that scale');
  }
  await panel(page, 'properties');
  await shows('the sheet of a line between two shapes', () => sheetOf(page), 'Line Between two anchor points');
  if (!same(await rowsOf(page), ['Route', 'Begin', 'End', 'Stroke type', 'Size', 'Colour', 'Colour value'])) {
    fail(`the sheet of a line has the rows ${JSON.stringify(await rowsOf(page))}`);
  }
  if (!same(await choices('Route'), ['Straight', 'Curve', 'Angled', 'Rounded'])) {
    fail(`the routes are ${JSON.stringify(await choices('Route'))}`);
  }
  /* every type of begin and of end, each chosen apart from the other */
  for (const type of [...ENDS.slice(1), 'none']) {
    await field(page, 'Begin').selectOption(type);
    await looks(`the begin is ${type}`, straight, 'begin', type);
    await looks(
      `the begin is ${type}`,
      straight,
      'marks',
      type === 'none' ? ['route', 'end'] : ['route', 'begin', 'end'],
    );
    await looks(`the begin is ${type}`, straight, 'end', 'arrow');
  }
  for (const type of ['none', ...ENDS.slice(2), 'arrow']) {
    await field(page, 'End').selectOption(type);
    await looks(`the end is ${type}`, straight, 'end', type);
    await looks(`the end is ${type}`, straight, 'marks', type === 'none' ? ['route'] : ['route', 'end']);
  }
  /* both ends stay where they are whatever is drawn at them */
  await on('the ends were changed', straight, 'from', a, 'right');
  await on('the ends were changed', straight, 'to', b, 'left');
  /* its size, its stroke type and its colour */
  before = await text();
  await field(page, 'Size').selectOption('3');
  await looks('another size', straight, 'size', 3);
  await field(page, 'Stroke type').selectOption('dotted');
  await looks('another stroke type', straight, 'dash', 'dotted');
  await field(page, 'Colour').locator('.sw[data-sw="blue"]').click();
  await looks('another colour', straight, 'colour', 'var(--blue)');
  await filed('the look of a line is changed', straight, 'end: arrow, size: 3, dash: dotted, colour: blue }', before);
  await undo('Change line');
  await looks('Undo of another colour', straight, 'colour', 'var(--fg)');
  /* its route, afterwards (FR-020) */
  await field(page, 'Route').selectOption('angled');
  await looks('another route', straight, 'route', 'angled');
  await filed('another route', straight, 'route: angled, from:');
  await field(page, 'Route').selectOption('curve');
  await shows('the handles of a line that is a curve now', handles, ['bend', 'from', 'to']);
  await field(page, 'Route').selectOption('straight');
  await looks('the route it had', straight, 'route', 'straight');
  await shows('the handles of a line that is straight again', handles, ['from', 'to']);
  if (read) {
    await filed('the route it had', straight, now => !now.includes('route:'));
  }

  /* ---- two lines at once: what they do not have the same is said, and one change is of both (FR-023) ---- */
  await clickLine(curve, 'Shift');
  await selected('a click with Shift on another line', [straight, curve]);
  await shows('the sheet of two lines', () => sheetOf(page), '2 objects Selected together');
  if (await tool.locator('#sc-ends').count()) {
    fail('two lines that are selected have the handles of one');
  }
  before = await text();
  await field(page, 'End').selectOption('diamond');
  await looks('two lines are given an end', straight, 'end', 'diamond');
  await looks('two lines are given an end', curve, 'end', 'diamond');
  if (read) {
    await filed('two lines are given an end', straight, 'end: diamond');
    await filed('two lines are given an end', curve, 'end: diamond');
    const changed = linesOf(await read()).filter((each, index) => each !== linesOf(before)[index]);
    if (changed.length !== 2) {
      fail(`an end given to two lines changed ${changed.length} lines of the file`);
    }
  }
  await undo('Change 2 objects');
  await looks('Undo of the end of two lines', straight, 'end', 'arrow');
  await looks('Undo of the end of two lines', curve, 'end', 'arrow');

  /* ---- a shape is moved, turned and scaled, and its lines follow it (FR-022) ---- */
  await page.keyboard.press('Escape');
  await selected('Escape', []);
  /* a shape that has no fill is clicked and dragged on its line, beside the handles of its frame */
  await click(60, 30);
  await selected('a click on the line of a shape', [a]);
  before = await text();
  await pull([60, 30], [80, 70], {
    meanwhile: async () => {
      /* while it is moved its lines are drawn where it is, and no object twice */
      await shows(
        'the lines that follow a shape while it is moved',
        () => tool.locator('#sc-trailing [data-el]').evaluateAll(list => list.map(each => each.dataset.el)),
        [straight, curve],
      );
      const lifted = () =>
        tool.locator(`#sc-lifted [data-el="${a}"]`).evaluate(element => {
          const placed = /^translate\((-?[\d.]+) (-?[\d.]+)\)/;
          const [, x, y] = placed.exec(element.getAttribute('transform'));
          const [, dx, dy] = placed.exec(element.parentElement.getAttribute('transform'));
          const box = element.getBBox();
          return [Number(x) + Number(dx) + box.width, Number(y) + Number(dy) + box.height / 2];
        });
      await shows(
        'where a line starts while its shape is moved, beside where the anchor point of the shape is',
        async () => [(await one(straight))?.from, await lifted()],
        ([from, anchor]) => !!from && isAt(from, anchor, 0.6),
      );
    },
  });
  await shows(
    'where the shape is after it was moved',
    async () => (await shape(a)).y,
    y => near(y, 70, 0.11),
  );
  await on('its shape is moved', straight, 'from', a, 'right');
  await on('its shape is moved', curve, 'from', a, 'bottom');
  await on('another shape is moved', straight, 'to', b, 'left');
  /* in the file the shape that was moved is the one changed line: a line says where its end last was written */
  await filed('a shape with lines is moved', a, 'y: 70,', before);
  await pull(await handle('turn'), [200, 60]);
  await shows(
    'how far the shape is turned',
    async () => (await shape(a)).rotation,
    rotation => rotation > 20,
  );
  await on('its shape is turned', straight, 'from', a, 'right');
  await on('its shape is turned', curve, 'from', a, 'bottom');
  /* a corner is dragged the way its diagonal points, as the shape is turned */
  const corner = await handle('se');
  const turned = ((await shape(a)).rotation * Math.PI) / 180;
  const along = [120 * Math.cos(turned) - 80 * Math.sin(turned), 120 * Math.sin(turned) + 80 * Math.cos(turned)];
  await pull(corner, [corner[0] + along[0] * 0.3, corner[1] + along[1] * 0.3]);
  await shows(
    'how wide the shape is after it was scaled',
    async () => (await shape(a)).width,
    width => width > 125,
  );
  await on('its shape is scaled', straight, 'from', a, 'right');
  await on('its shape is scaled', curve, 'from', a, 'bottom');
  await undo('Scale shape');
  await undo('Turn shape');
  await undo('Move shape');
  await shows(
    'where the shape is once all is taken back',
    async () => (await shape(a)).y,
    y => near(y, 30, 0.11),
  );
  await on('all is taken back', straight, 'from', a, 'right');
  if (read) {
    await shows('the file once all is taken back', read, before, 1000);
  }

  /* ---- an end is dragged loose, and onto an anchor point of another shape (FR-021) ---- */
  await clickLine(straight);
  await selected('a click on a line', [straight]);
  before = await text();
  await pull(await handle('to', '#sc-ends'), [300, 180], {
    meanwhile: () =>
      shows('the anchor points that show while an end is dragged beside every shape', () => anchorsShown(page), []),
  });
  await shows(
    'where an end is that was dragged loose',
    async () => (await one(straight))?.to,
    place => !!place && isAt(place, [300, 180]),
  );
  await on('its other end was dragged', straight, 'from', a, 'right');
  await filed('an end is dragged loose', straight, 'to: { x: 300, y: 180 }', before);
  await shows('the sheet of a line with one loose end', () => sheetOf(page), 'Line On a shape at one end');
  await selected('an end was dragged', [straight]);
  await pull(await handle('to', '#sc-ends'), [245, 268], {
    meanwhile: () =>
      shows('the anchor points that show while an end is dragged onto a shape', () => anchorsShown(page), [
        { of: c, ids: ['top', 'right', 'bottom', 'left'], on: ['top'] },
      ]),
  });
  await on('an end is dragged onto another shape', straight, 'to', c, 'top');
  await filed('an end is dragged onto another shape', straight, `to: ${await endOn(c, 'top')}`, before);
  await shows('the sheet of a line between two shapes again', () => sheetOf(page), 'Line Between two anchor points');
  await undo('Reconnect line');
  await shows(
    'where the end is after Undo',
    async () => (await one(straight))?.to,
    place => !!place && isAt(place, [300, 180]),
  );
  await redo('Reconnect line');
  await on('Redo of an end that was dragged', straight, 'to', c, 'top');
  /* an end that is let go where it was changes nothing */
  const kept = await text();
  const there = await handle('from', '#sc-ends');
  await pull(there, [there[0] - 6, there[1] + 5]);
  await page.waitForTimeout(250);
  await on('an end is let go on its own anchor point', straight, 'from', a, 'right');
  if (read && (await read()) !== kept) {
    fail('an end that was let go on its own anchor point changed the file');
  }

  /* ---- the bend of a curve is dragged by the handle on its line (FR-022) ---- */
  await clickLine(curve);
  await selected('a click on a curve', [curve]);
  await shows('the handles of a curve', handles, ['bend', 'from', 'to']);
  before = await text();
  const was = (await one(curve))?.d;
  const bend = await handle('bend', '#sc-ends');
  const bent = [bend[0] + 40, bend[1] - 30];
  await pull(bend, bent);
  await shows(
    'how a curve is drawn once it is bent',
    async () => (await one(curve))?.d,
    d => d !== was,
  );
  /* the handle is where it was let go, and both ends are where they were */
  await shows(
    'where the handle of the bend is',
    () => handle('bend', '#sc-ends'),
    place => !!place && isAt(place, bent, 1),
  );
  await on('a curve is bent', curve, 'from', a, 'bottom');
  await on('a curve is bent', curve, 'to', c, 'left');
  await filed('a curve is bent', curve, now => /, end: arrow, bend: \[-?[\d.]+, -?[\d.]+\] \}$/.test(now), before);
  await undo('Bend line');
  await shows('how a curve is drawn after Undo of its bend', async () => (await one(curve))?.d, was);
  if (read) {
    await shows('the file after Undo of a bend', read, before, 1000);
  }

  /* ---- a shape is deleted: its line stays, with that end loose where it was (FR-024) ---- */
  await page.keyboard.press('Escape');
  await click(410, 25);
  await selected('a click on the line of the second shape', [b]);
  before = await text();
  const [fromX, fromY] = (await anchorAt(b, 'bottom')).map(tenth);
  await page.keyboard.press('Delete');
  await holds('a shape with a line is deleted', 7);
  await shows('how many lines are drawn after their shape is deleted', async () => (await drawnLines(page)).length, 5);
  await shows(
    'where the end is whose shape is deleted',
    async () => (await one(angled))?.from,
    place => !!place && isAt(place, [fromX, fromY]),
  );
  await on('the shape of its other end is deleted', angled, 'to', c, 'right');
  await filed('a shape with a line is deleted', angled, `from: { x: ${fromX}, y: ${fromY} }, to: { object: ${c},`);
  await undo('Delete shape');
  await holds('Undo of Delete', 8);
  if (read) {
    await shows('the file after Undo of Delete', read, before, 1000);
  }

  /* ---- a line is copied without its shapes, which leaves its ends loose, and with them (FR-042) ---- */
  await clickLine(curve);
  await selected('a click on a curve', [curve]);
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await holds('a line is pasted', 9);
  drawn = await drawnLines(page);
  const pasted = drawn[drawn.length - 1];
  await selected('a line is pasted', [pasted.id]);
  const original = await one(curve);
  if (pasted.route !== 'curve' || !isAt(pasted.from, [original.from[0] + 16, original.from[1] + 16])) {
    fail(`a line that is pasted without its shapes is ${JSON.stringify(pasted)}`);
  }
  await shows('the sheet of a line that was copied alone', () => sheetOf(page), 'Line Loose at both ends');
  await filed('a line is pasted', pasted.id, now =>
    /from: \{ x: [\d.]+, y: [\d.]+ \}, to: \{ x: [\d.]+, y: [\d.]+ \}/.test(now),
  );
  await undo('Paste line');
  await holds('Undo of Paste', 8);
  /* with both its shapes: the copy of the line is on the copies of the shapes */
  await click(60, 30);
  await click(250, 340, 'Shift');
  await clickLine(curve, 'Shift');
  await selected('two shapes and the line between them are selected', [a, c, curve]);
  await page.keyboard.press('Control+d');
  await holds('two shapes and their line are duplicated', 11);
  /* the copies are selected once the page drew them, which can be a moment after their lines are in the file */
  await shows(
    'what is selected after Duplicate',
    () => selectedOf(page),
    copies => copies.length === 3 && !copies.some(id => [a, c, curve].includes(id)),
  );
  const [copyA, copyC] = (await shapesOf(page)).slice(-2).map(each => each.id);
  drawn = await drawnLines(page);
  const copied = drawn[drawn.length - 1].id;
  await on('a line is duplicated with its shapes', copied, 'from', copyA, 'bottom');
  await on('a line is duplicated with its shapes', copied, 'to', copyC, 'left');
  await filed(
    'a line is duplicated with its shapes',
    copied,
    now =>
      now.includes(`from: { object: ${copyA}, anchor: bottom,`) &&
      now.includes(`to: { object: ${copyC}, anchor: left,`),
  );
  await undo('Duplicate 3 objects');
  await holds('Undo of Duplicate', 8);

  await once('connection lines');
  const errors = await page.locator('.toast.err').count();
  if (errors) {
    fail(`an error was said: ${await page.locator('.toast.err').allInnerTexts()}`);
  }
}
