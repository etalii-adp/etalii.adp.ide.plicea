/* A Scribbles document as a person sees it and moves over it (spec 100, user story 1), made on a document that is
   open in the page. The online version and a clone make the same gestures, so they are written once: `handWritten` reads
   what is drawn of a file that was written by hand, with a stroke of every pen and every stroke type, and `surface`
   zooms and pans it. Where the document is a file, read gives what the file holds. */

const KIND = 'adp/knowledge-scribbles@0.0.1';
const PENS = ['pen', 'pencil', 'brush', 'marker', 'highlighter'];
const DASHES = ['solid', 'dashed', 'dotted', 'dash-dot'];
const COLOURS = ['ink', 'grey', 'red', 'orange', 'yellow', 'lime', 'green', 'teal', 'blue', 'purple', 'pink', 'brown'];
/* the size every stroke of the file has but the dots */
const SIZE = 4;
/* how a pen draws (research R7): how many times the size its line is wide, how its ends are, and how far it is seen
   through; a brush is a filled outline */
const LOOKS = {
  pen: { times: 1, ends: 'round', opacity: 1 },
  pencil: { times: 0.6, ends: 'round', opacity: 0.7 },
  brush: { times: 1, outline: true },
  marker: { times: 2.5, ends: 'round', opacity: 1 },
  highlighter: { times: 4, ends: 'butt', opacity: 0.35 },
};
/* a stroke type as multiples of the width that is drawn: what is drawn, what is left out, and so on */
const PATTERNS = {
  round: { dashed: [2, 3], dotted: [0, 2], 'dash-dot': [2, 3, 0, 3] },
  butt: { dashed: [3, 2], dotted: [1, 1], 'dash-dot': [3, 2, 1, 2] },
};
const tenth = value => Math.round(value * 10) / 10;
/* a wave of a number of points in a box */
const wave = (count, width, height) =>
  Array.from({ length: count }, (_, at) => [
    tenth((at * width) / (count - 1)),
    tenth(height / 2 + (height / 2) * Math.sin(at / 2)),
  ]).flat();

/* the strokes of the file: one of every pen in every stroke type, in a colour of the palette each */
const GRID = PENS.flatMap((pen, row) =>
  DASHES.map((dash, column) => ({
    id: 'a' + String(row * DASHES.length + column + 1).padStart(9, '0'),
    order: row * DASHES.length + column + 1,
    pen,
    dash,
    colour: COLOURS[(row * DASHES.length + column) % COLOURS.length],
    x: 20 + column * 250,
    y: 20 + row * 60,
  })),
);
const POINTS = wave(24, 220, 30);
const WIDTHS = Array.from({ length: 24 }, (_, at) => tenth(0.4 + 1.4 * Math.abs(Math.sin(at / 4))));
const gridLine = ({ id, order, pen, dash, colour, x, y }) =>
  `  - { id: ${id}, type: stroke, order: ${order}, x: ${x}, y: ${y}, width: 220, height: 30` +
  (pen === 'pen' ? '' : `, pen: ${pen}`) +
  (dash === 'solid' ? '' : `, dash: ${dash}`) +
  `, size: ${SIZE}, colour: ${colour}, points: [${POINTS.join(', ')}]` +
  (pen === 'brush' ? `, widths: [${WIDTHS.join(', ')}]` : '') +
  ' }';
/* and four more: a dot of a pen and of a brush, a stroke that is turned and has a colour of its own, and a highlighter
   that lies under everything */
const MORE = [
  '  - { id: d000000001, type: stroke, order: 90, x: 40, y: 340, width: 0, height: 0, size: 12, colour: red, points: [0, 0] }',
  '  - { id: d000000002, type: stroke, order: 91, x: 80, y: 340, width: 0, height: 0, pen: brush, size: 12, colour: blue, points: [0, 0] }',
  '  - { id: d000000003, type: stroke, order: 92, x: 140, y: 330, width: 100, height: 20, rotation: 30, size: 3, colour: "#ff00aa", points: [0, 0, 50, 20, 100, 0] }',
  '  - { id: d000000004, type: stroke, order: -1, x: 120, y: 30, width: 300, height: 200, pen: highlighter, size: 6, colour: yellow, points: [0, 0, 300, 200] }',
];
/* the lines of the objects of the file, in the order a person wrote them in */
export const HAND_LINES = [...GRID.map(gridLine), ...MORE];
/* the file of a document with those strokes, under what identifies it */
export const handFile = (id, name) => `id: ${id}\nname: "${name}"\nkind: ${KIND}\nobjects:\n${HAND_LINES.join('\n')}\n`;
/* the objects from the one that lies under all to the one that lies over all: by their order */
const STACKED = ['d000000004', ...GRID.map(stroke => stroke.id), 'd000000001', 'd000000002', 'd000000003'];

export const fail = what => {
  throw new Error(what);
};
export const same = (one, other) => JSON.stringify(one) === JSON.stringify(other);
export const near = (one, other, by = 0.01) => Math.abs(one - other) <= by;
/* waits until the page shows something as it is expected, and says what it shows where it does not */
export async function shows(what, now, expected, within = 3000) {
  const until = Date.now() + within;
  for (;;) {
    const is = await now();
    if (typeof expected === 'function' ? expected(is) : same(is, expected)) {
      return is;
    }
    if (Date.now() > until) {
      fail(
        `${what}: ${JSON.stringify(is)}${typeof expected === 'function' ? '' : ` where ${JSON.stringify(expected)} was expected`}`,
      );
    }
    await new Promise(next => setTimeout(next, 25));
  }
}

/* where the surface is and how far it is zoomed, as the page says it on the one element that carries both */
export const viewOf = page =>
  page.locator('#sc-plane').evaluate(plane => {
    const said = /^translate\((-?[\d.]+) (-?[\d.]+)\) scale\((-?[\d.e-]+)\)$/.exec(plane.getAttribute('transform'));
    return said ? { x: Number(said[1]), y: Number(said[2]), k: Number(said[3]) } : plane.getAttribute('transform');
  });
const zoomSaid = async page => (await page.locator('#sc-z').textContent()).trim();
export const roomOf = page => page.locator('#sc-surface').boundingBox();
/* What the page holds of a selector, read in one go. A locator's evaluateAll takes two steps, finding its elements
   and then asking them, and the page may draw between the two: an element that was drawn anew by then is in the page
   no longer, has no box, and is read as one at 0,0 that is nothing wide. A Scribbles document draws anew without a
   gesture: what was moved is drawn on the layer of the move until the document holds the move, and in its place from
   then on. So what is measured of a drawing is asked with this, which finds and asks in one step. */
export const allOf = (page, selector, read) =>
  page.evaluate(`(${read})([...document.querySelectorAll(${JSON.stringify(selector)})])`);
/* a view that is another one by what a gesture was to do to it */
const viewIs = (what, is, expected) => {
  if (!near(is.x, expected.x, 0.6) || !near(is.y, expected.y, 0.6) || !near(is.k, expected.k, expected.k * 0.005)) {
    fail(`${what}: the surface is at ${JSON.stringify(is)} where ${JSON.stringify(expected)} was expected`);
  }
};

/* What is drawn of the file written by hand: every object once, in its order, each as its pen and its stroke type
   say, in the colour of the palette the theme has for it. */
export async function handWritten(page) {
  const tool = page.locator('#doc .tool');
  await shows(
    'how many objects the surface says it draws',
    () => tool.locator('#sc').getAttribute('data-objects'),
    String(HAND_LINES.length),
  );
  const drawn = await allOf(page, '#doc .tool #sc-plane > [data-el]', list =>
    list.map(element => {
      const line = element.matches('path') ? element : null;
      const outline = element.querySelector(':scope > path, :scope > g > path');
      const mask = element.querySelector(':scope > mask > path');
      const box = element.getBoundingClientRect();
      const said = (from, name) => from?.getAttribute(name) ?? null;
      return {
        id: element.dataset.el,
        type: element.dataset.type,
        pen: element.dataset.pen,
        dash: element.dataset.dash,
        placed: said(element, 'transform'),
        line: line && {
          d: said(line, 'd'),
          colour: said(line, 'stroke'),
          fill: said(line, 'fill'),
          width: Number(said(line, 'stroke-width')),
          ends: said(line, 'stroke-linecap'),
          dashes: said(line, 'stroke-dasharray'),
          opacity: Number(said(line, 'opacity') ?? 1),
        },
        outline: outline && { d: said(outline, 'd'), colour: said(outline, 'fill'), line: said(outline, 'stroke') },
        mask: mask && {
          id: said(mask.parentElement, 'id'),
          used: said(element.querySelector(':scope > g'), 'mask'),
          dashes: said(mask, 'stroke-dasharray'),
          ends: said(mask, 'stroke-linecap'),
        },
        seen: box.width > 0 || box.height > 0,
      };
    }),
  );
  if (
    !same(
      drawn.map(object => object.id),
      STACKED,
    )
  ) {
    fail(`the objects are not drawn once each from the lowest to the highest: ${drawn.map(object => object.id)}`);
  }
  const byId = new Map(drawn.map(object => [object.id, object]));
  const dashesOf = (dash, width, ends) =>
    dash === 'solid'
      ? null
      : PATTERNS[ends][dash].map(times => String(Math.round(times * width * 100) / 100)).join(' ');
  for (const stroke of GRID) {
    const is = byId.get(stroke.id);
    const what = `the ${stroke.dash} stroke of the ${stroke.pen}`;
    const look = LOOKS[stroke.pen];
    const width = SIZE * look.times;
    const colour = `var(--${{ ink: 'fg', grey: 'muted' }[stroke.colour] ?? stroke.colour})`;
    if (!same([is.type, is.pen, is.dash], ['stroke', stroke.pen, stroke.dash])) {
      fail(`${what} says it is ${JSON.stringify([is.type, is.pen, is.dash])}`);
    }
    if (is.placed !== `translate(${stroke.x} ${stroke.y})`) {
      fail(`${what} is placed by ${is.placed}`);
    }
    if (!is.seen) {
      fail(`${what} takes no room on the page`);
    }
    if (look.outline) {
      /* a brush is an outline that is filled, as wide as its points say; with a stroke type it shows through a mask
         of dashes along its middle */
      if (is.line || !is.outline) {
        fail(`${what} is a line and no filled outline`);
      }
      if (!same([is.outline.colour, is.outline.line], [colour, 'none'])) {
        fail(`${what} is filled with ${is.outline.colour} and lined with ${is.outline.line}, where ${colour} fills it`);
      }
      if (!/^M[-\d. ]+(Q[-\d. ]+)+L[-\d. ]+A[-\d. ]+(Q[-\d. ]+)+L[-\d. ]+A[-\d. ]+Z$/.test(is.outline.d)) {
        fail(`${what} is no closed outline of two sides and two round ends: ${is.outline.d.slice(0, 80)}`);
      }
      const masked = is.mask && [is.mask.used, is.mask.dashes, is.mask.ends];
      const expected =
        stroke.dash === 'solid' ? null : [`url(#${is.mask?.id})`, dashesOf(stroke.dash, width, 'butt'), 'butt'];
      if (!same(masked, expected) || (is.mask && is.mask.id !== `sc-dash-${stroke.id}`)) {
        fail(`${what} shows through ${JSON.stringify(is.mask)}, where ${JSON.stringify(expected)} was expected`);
      }
      continue;
    }
    if (!is.line) {
      fail(`${what} is no line`);
    }
    const { line } = is;
    if (!/^M0 [\d.]+(Q[-\d. ]+){22}L220 [\d.]+$/.test(line.d)) {
      fail(`${what} is no smooth curve through its 24 points: ${line.d.slice(0, 80)}`);
    }
    if (!near(line.width, width, 1e-6)) {
      fail(`${what} is ${line.width} wide, where a size of ${SIZE} is ${width}`);
    }
    const said = [line.colour, line.fill, line.ends, line.dashes, Math.round(line.opacity * 100) / 100];
    const expected = [colour, 'none', look.ends, dashesOf(stroke.dash, width, look.ends), look.opacity];
    if (!same(said, expected)) {
      fail(`${what} is drawn as ${JSON.stringify(said)}, where ${JSON.stringify(expected)} was expected`);
    }
  }
  /* one point is a dot: a line of no length with round ends, which a browser draws as a dot and gives no box, and
     for a brush a circle as wide as its size */
  const [dot, blot, turned, under] = ['d000000001', 'd000000002', 'd000000003', 'd000000004'].map(id => byId.get(id));
  if (!same([dot.line?.d, dot.line?.ends, dot.line?.width], ['M0 0L0 0', 'round', 12])) {
    fail(`a stroke of one point is no dot: ${JSON.stringify(dot)}`);
  }
  if (blot.outline?.d !== 'M-6 0A6 6 0 1 0 6 0A6 6 0 1 0 -6 0Z' || !blot.seen) {
    fail(`a brush stroke of one point is no circle of its size: ${JSON.stringify(blot.outline)}`);
  }
  /* a stroke that is turned is turned about the middle of its box, and a colour that is no name is drawn as it is */
  if (!same([turned.placed, turned.line?.colour], ['translate(140 330) rotate(30 50 10)', '#ff00aa'])) {
    fail(`the turned stroke is placed by ${turned.placed} in ${turned.line?.colour}`);
  }
  if (!same([under.pen, under.line?.width, under.line?.opacity], ['highlighter', 24, 0.35])) {
    fail(`the highlighter under everything is drawn as ${JSON.stringify(under.line)}`);
  }
  /* the colours are those of the theme that shows: none of them is the colour of the surface */
  const colours = await tool.locator('#sc-surface').evaluate(surface => {
    const ground = getComputedStyle(surface).backgroundColor;
    const used = [...surface.querySelectorAll('#sc-plane [data-el]')].map(element => {
      const part = element.matches('path') ? element : element.querySelector('path[fill]:not([fill="none"])');
      const style = getComputedStyle(part);
      return [element.dataset.el, style.stroke !== 'none' ? style.stroke : style.fill];
    });
    return { ground, used };
  });
  const lost = colours.used.filter(([, colour]) => colour === colours.ground || !/^(rgb|color|oklch|#)/.test(colour));
  if (lost.length) {
    fail(`drawn in the colour of the surface (${colours.ground}), or in none: ${JSON.stringify(lost)}`);
  }
}

/* The surface of the document written by hand: it opens with everything in sight, the wheel zooms around the
   pointer, the controls zoom, say the zoom and bring everything back in sight, a drag with the right button and two
   fingers move it, and where it was left is kept for the document
   in this window and is not in its file. leave shows another document and this one again; again loads the page
   again and shows it. */
export async function surface(page, { read, leave, again }) {
  const tool = page.locator('#doc .tool');
  const was = read ? await read() : undefined;
  const inSight = () =>
    tool.locator('#sc-surface').evaluate(surface => {
      const room = surface.getBoundingClientRect();
      return [...surface.querySelectorAll('#sc-plane > [data-el]')]
        .filter(element => {
          const box = element.getBoundingClientRect();
          return (
            box.left < room.left - 1 ||
            box.top < room.top - 1 ||
            box.right > room.right + 1 ||
            box.bottom > room.bottom + 1
          );
        })
        .map(element => element.dataset.el);
    });

  /* ---- a document that is opened for the first time has everything in sight, and no closer than 100% ---- */
  const first = await shows(
    'the surface of a document that is opened for the first time',
    () => viewOf(page),
    view => typeof view === 'object',
  );
  if (first.k > 1) {
    fail(`a document opens closer than 100%: ${first.k}`);
  }
  if ((await inSight()).length) {
    fail(`not in sight when the document is opened: ${await inSight()}`);
  }
  await shows('what the controls say the zoom is', () => zoomSaid(page), `${Math.round(first.k * 100)}%`);
  const room = await roomOf(page);
  const [midX, midY] = [room.width / 2, room.height / 2];
  /* the drawing reaches as close to an edge as the margin, where it is not shown at 100% */
  if (first.k < 1) {
    const edges = await tool.locator('#sc-plane').evaluate((plane, surface) => {
      const [box, around] = [plane.getBoundingClientRect(), document.querySelector(surface).getBoundingClientRect()];
      return [box.left - around.left, box.top - around.top, around.right - box.right, around.bottom - box.bottom];
    }, '#sc-surface');
    if (!(Math.min(...edges) >= 8 && Math.min(...edges) <= 40)) {
      fail(`a drawing that is fitted is ${Math.min(...edges).toFixed(0)} px from the nearest edge`);
    }
  }

  /* ---- the wheel zooms around the pointer: what is under it stays under it ---- */
  const under = (view, x, y) => ({ x: (x - view.x) / view.k, y: (y - view.y) / view.k });
  const [atX, atY] = [Math.round(room.width * 0.3), Math.round(room.height * 0.35)];
  const before = under(first, atX, atY);
  await page.mouse.move(room.x + atX, room.y + atY);
  await page.mouse.wheel(0, -240);
  const closer = await shows(
    'the zoom after the wheel was turned away',
    () => viewOf(page),
    view => view.k > first.k,
  );
  const after = under(closer, atX, atY);
  if (!near(before.x, after.x, 1) || !near(before.y, after.y, 1)) {
    fail(
      `the wheel does not zoom around the pointer: ${JSON.stringify(before)} was under it, and ${JSON.stringify(after)} is`,
    );
  }
  await shows('what the controls say after the wheel', () => zoomSaid(page), `${Math.round(closer.k * 100)}%`);
  await page.mouse.wheel(0, 240);
  await shows(
    'the zoom after the wheel was turned back',
    () => viewOf(page),
    view => near(view.k, first.k, first.k * 0.01),
  );

  /* ---- the controls: +, − and Fit ---- */
  await page.locator('#sc-fit').click();
  viewIs('Fit after the wheel', await viewOf(page), first);
  await page.locator('#sc-in').click();
  const into = await viewOf(page);
  if (!(into.k > first.k)) {
    fail(`+ does not zoom in: ${into.k} after ${first.k}`);
  }
  /* the controls zoom around the middle of the surface */
  const [middle, stays] = [under(first, midX, midY), under(into, midX, midY)];
  if (!near(middle.x, stays.x, 1) || !near(middle.y, stays.y, 1)) {
    fail('+ does not zoom around the middle of the surface');
  }
  await shows('what the controls say after +', () => zoomSaid(page), `${Math.round(into.k * 100)}%`);
  await page.locator('#sc-out').click();
  viewIs('− after +', await viewOf(page), first);
  /* as far out and as far in as a drawing goes, where the control that goes further is not in use */
  await page.mouse.move(room.x + midX, room.y + midY);
  for (let turns = 0; turns < 40 && (await viewOf(page)).k > 0.1; turns++) {
    await page.mouse.wheel(0, 600);
  }
  await shows('how far out the surface zooms', () => zoomSaid(page), '10%');
  if (!(await page.locator('#sc-out').isDisabled())) {
    fail('− is in use at 10%');
  }
  for (let turns = 0; turns < 60 && (await viewOf(page)).k < 8; turns++) {
    await page.mouse.wheel(0, -600);
  }
  await shows('how far in the surface zooms', () => zoomSaid(page), '800%');
  if (!(await page.locator('#sc-in').isDisabled())) {
    fail('+ is in use at 800%');
  }
  await page.locator('#sc-fit').click();
  viewIs('Fit after the limits', await viewOf(page), first);

  /* ---- a drag with the right button (the one that moves every canvas, gestures.ts) moves the surface, where Select is chosen too; with the left button Select
     draws a frame from the empty surface instead (scribbles-select-walk.mjs) ---- */
  await tool.locator('#sc-surface').focus();
  await page.keyboard.press('v');
  for (const [button, byX, byY] of [
    ['right', 90, 40],
    ['right', -60, 70],
  ]) {
    const from = await viewOf(page);
    await page.mouse.move(room.x + midX, room.y + midY);
    await page.mouse.down({ button });
    await page.mouse.move(room.x + midX + byX / 2, room.y + midY + byY / 2, { steps: 2 });
    if (!(await tool.locator('#sc.pan').count())) {
      fail(`the surface does not show that the ${button} button moves it`);
    }
    await page.mouse.move(room.x + midX + byX, room.y + midY + byY, { steps: 2 });
    await page.mouse.up({ button });
    viewIs(`a drag with the ${button} button`, await viewOf(page), { x: from.x + byX, y: from.y + byY, k: from.k });
    if (await tool.locator('#sc.pan').count()) {
      fail(`the surface still shows a drag after the ${button} button was let go`);
    }
  }

  /* ---- two fingers zoom and move at once: what was between them stays between them ---- */
  const from = await viewOf(page);
  const fingers = { a: [midX - 50, midY], b: [midX + 50, midY], b2: [midX + 110, midY + 40] };
  await tool.locator('#sc-surface').evaluate((surface, { a, b, b2 }) => {
    const box = surface.getBoundingClientRect();
    const touch = (type, pointerId, [x, y]) =>
      surface.dispatchEvent(
        new PointerEvent(type, {
          pointerId,
          pointerType: 'touch',
          isPrimary: pointerId === 11,
          button: type === 'pointermove' ? -1 : 0,
          buttons: type === 'pointerup' ? 0 : 1,
          clientX: box.left + x,
          clientY: box.top + y,
          bubbles: true,
          cancelable: true,
        }),
      );
    touch('pointerdown', 11, a);
    touch('pointerdown', 12, b);
    touch('pointermove', 12, b2);
    touch('pointerup', 12, b2);
    touch('pointerup', 11, a);
  }, fingers);
  const pinched = await viewOf(page);
  const apart = Math.hypot(fingers.b2[0] - fingers.a[0], fingers.b2[1] - fingers.a[1]) / 100;
  if (!near(pinched.k, from.k * apart, from.k * apart * 0.01)) {
    fail(`two fingers that go ${apart.toFixed(2)} times as far apart zoom from ${from.k} to ${pinched.k}`);
  }
  const [between, now] = [
    under(from, midX, midY),
    under(pinched, (fingers.a[0] + fingers.b2[0]) / 2, (fingers.a[1] + fingers.b2[1]) / 2),
  ];
  if (!near(between.x, now.x, 1) || !near(between.y, now.y, 1)) {
    fail(`what was between two fingers is not between them after they moved: ${JSON.stringify([between, now])}`);
  }

  /* ---- where the surface was left is kept for the document, in this window, and is not in its file ---- */
  const left = await viewOf(page);
  if (leave) {
    await leave();
    viewIs(
      'the surface after another document was shown',
      await shows(
        'the surface again',
        () => viewOf(page),
        view => typeof view === 'object',
      ),
      left,
    );
  }
  if (again) {
    await again();
    viewIs(
      'the surface after the page was loaded again',
      await shows(
        'the surface again',
        () => viewOf(page),
        view => typeof view === 'object',
      ),
      left,
    );
  }
  if (read && (await read()) !== was) {
    fail('zooming and moving the surface changed the file of the document');
  }
  /* and Fit shows everything again */
  await page.locator('#sc-fit').click();
  viewIs('Fit at the end', await viewOf(page), first);
  if ((await inSight()).length) {
    fail(`not in sight after Fit: ${await inSight()}`);
  }
}

/* The surface of a document that holds nothing: at 100%, from its origin, with its controls. */
export async function emptySurface(page) {
  const tool = page.locator('#doc .tool');
  await shows('how many objects an empty document draws', () => tool.locator('#sc').getAttribute('data-objects'), '0');
  await shows('where an empty document shows', () => viewOf(page), { x: 0, y: 0, k: 1 });
  await shows('what the controls say of an empty document', () => zoomSaid(page), '100%');
  /* nothing but what follows a pen while it draws and the frame that is drawn to select with, which are nothing
     until a gesture makes them */
  if (await tool.locator('#sc-plane > :not(#sc-live):not(#sc-band)').count()) {
    fail('an empty document draws something');
  }
  if (await tool.locator('#sc-live').getAttribute('d')) {
    fail('something follows a pen that does not draw');
  }
  if (Number(await tool.locator('#sc-band').getAttribute('width'))) {
    fail('a frame is drawn that nobody draws');
  }
  if ((await tool.locator('#sc').getAttribute('data-selected')) !== '0') {
    fail('an empty document has a selection');
  }
}

/* the row of views of a Scribbles document: Text and Diagram, the Diagram the one it opens in */
export async function waysOf(page) {
  const ways = await page
    .locator('[data-dm]')
    .evaluateAll(list =>
      list.map(button => [button.dataset.dm, button.textContent.trim(), button.classList.contains('on')]),
    );
  if (
    !same(ways, [
      ['text', 'Text', false],
      ['diagram', 'Diagram', true],
    ])
  ) {
    fail(`the row of views of a Scribbles document is ${JSON.stringify(ways)}`);
  }
}

/* ---- drawing (spec 100, user story 1, step 2) ---- */

/* a tool window of the page, brought up where it waits behind another */
export async function panel(page, name) {
  if (await page.locator(`[data-panel="${name}"]`).isHidden()) {
    await page.locator(`[data-tw="${name}"]`).click();
  }
  await page.locator(`[data-panel="${name}"]`).waitFor();
}
/* the way to work that is chosen, as the surface says it */
export const wayOf = page => page.locator('#sc').getAttribute('data-way');
const pressed = page =>
  page
    .locator('#toolbox [data-way]')
    .evaluateAll(list => list.filter(way => way.getAttribute('aria-pressed') === 'true').map(way => way.dataset.way));
/* chooses a way in the Toolbox, by a click */
export async function chooseWay(page, way) {
  await panel(page, 'toolbox');
  await page.locator(`#toolbox [data-way="${way}"]`).click();
  await shows('the way the surface has after a click in the Toolbox', () => wayOf(page), way);
  await shows('the way the Toolbox marks', () => pressed(page), [way]);
}
/* a field of the sheet the Properties show, by its label */
export const field = (page, label) => page.locator(`[data-panel="properties"] [data-f="${label}"]`);
export const sheetOf = page =>
  page
    .locator('[data-panel="properties"] .pg-head')
    .innerText()
    .then(text => text.replace(/\s+/g, ' ').trim());
const pointerOf = page => page.locator('#sc-surface').evaluate(surface => getComputedStyle(surface).cursor);
export const objectsOf = async page => Number(await page.locator('#sc').getAttribute('data-objects'));
/* the strokes that are drawn, from the one under all to the one over all, each as the page draws it */
export const strokesOf = page =>
  allOf(page, '#sc-plane > [data-el]', list =>
    list.map(element => {
      const line = element.matches('path') ? element : null;
      const fill = element.querySelector('path[fill]:not([fill="none"])');
      const box = element.getBoundingClientRect();
      return {
        id: element.dataset.el,
        pen: element.dataset.pen,
        dash: element.dataset.dash,
        colour: line ? line.getAttribute('stroke') : fill?.getAttribute('fill'),
        width: line ? Number(line.getAttribute('stroke-width')) : undefined,
        dashes: line?.getAttribute('stroke-dasharray') ?? null,
        outline: !line,
        box: [box.left, box.top, box.right, box.bottom].map(Math.round),
      };
    }),
  );
/* the lines of the objects of a document's file */
export const linesOf = text => text.split('\n').filter(line => line.startsWith('  - { id: '));
export const idOf = line => /^ {2}- \{ id: ((?:[0-9a-z]{25}|[0-9a-z]{10})), /.exec(line)?.[1];

/* Drags the mouse over places of the surface, given in pixels from its top left corner; held is called while the
   button is still down. */
export async function drag(page, places, held) {
  const room = await roomOf(page);
  await page.mouse.move(room.x + places[0][0], room.y + places[0][1]);
  await page.mouse.down();
  for (const [x, y] of places.slice(1)) {
    await page.mouse.move(room.x + x, room.y + y, { steps: 3 });
  }
  await held?.();
  await page.mouse.up();
}
/* Watches what the surface draws from now on, and answers a check of it: no object was drawn more than once at any
   moment. A stroke that was let go shows as it waits to be written and then as the document holds it, and never as
   both, which would draw a highlighter twice as dark for as long; and what is selected is drawn in its place or on
   the layer it is moved on, and never on both. */
export async function drawnOnce(page) {
  await page.evaluate(() => {
    window.drawnTwice = [];
    new MutationObserver(() => {
      const ids = [...document.querySelectorAll('#sc-plane [data-el]')].map(element => element.dataset.el);
      if (new Set(ids).size !== ids.length) {
        window.drawnTwice.push(ids.join(' '));
      }
    }).observe(document.querySelector('#doc'), { childList: true, subtree: true });
  });
  return async what => {
    const twice = await page.evaluate(() => window.drawnTwice);
    if (twice.length) {
      fail(`${what}: an object was drawn more than once at a moment: ${twice[0]}`);
    }
  };
}
/* one stroke more than there were, once the document holds it; answers the strokes */
async function oneMore(page, were, what) {
  await shows(`how many objects the document holds after ${what}`, () => objectsOf(page), were + 1);
  await shows(
    `how many strokes wait to be written after ${what}`,
    () => page.locator('#sc').getAttribute('data-waiting'),
    '0',
  );
  return strokesOf(page);
}

/* The ways to work on a drawing (FR-009): the Toolbox offers Select, the five pens and the two erasers
   (scribbles-erasers-walk.mjs) in a group of their own, a connection line of each route in another
   (scribbles-lines-walk.mjs) and a label and a memo in a third (scribbles-texts-walk.mjs), the one that is chosen is
   marked and the
   pointer shows it, a way is chosen by a click, by Enter and by its key, is not dragged and adds nothing; the
   Properties show what the chosen pen draws with, and the document with Select. */
export async function ways(page, name) {
  const tool = page.locator('#doc .tool');
  await panel(page, 'toolbox');
  /* a document opens with the pen chosen */
  await shows('the way a document opens with', () => wayOf(page), 'pen');
  const offered = await page
    .locator('#toolbox')
    .evaluate(box =>
      [...box.children].map(child =>
        child.matches('.tx-g')
          ? `[${child.textContent.trim()}]`
          : `${child.dataset.way ?? child.dataset.entry ?? child.className}:${child.textContent.trim()}`,
      ),
    );
  const expected = [
    '[Draw]',
    'select:Select',
    'pen:Pen',
    'pencil:Pencil',
    'brush:Brush',
    'marker:Marker',
    'highlighter:Highlighter',
    'eraser:Stroke eraser',
    'area-eraser:Area eraser',
    '[Connect]',
    'line:straight:Line',
    'line:curve:Curved line',
    'line:angled:Angled line',
    'line:rounded:Rounded line',
    '[Write]',
    'label:Label',
    'memo:Memo',
  ];
  /* under the ways are the primitives, group by group (scribbles-shapes-walk.mjs) */
  if (!same(offered.slice(0, expected.length), expected) || offered[expected.length] !== '[Basic shapes]') {
    fail(`the Toolbox of a Scribbles document offers ${JSON.stringify(offered.slice(0, expected.length + 1))}`);
  }
  await shows('the way the Toolbox marks at first', () => pressed(page), ['pen']);
  const head = (await page.locator('.tx-for').innerText()).replace(/\s+/g, ' ').trim();
  if (head !== `${name} Diagram`) {
    fail(`the Toolbox says it is for "${head}"`);
  }
  if ((await pointerOf(page)) !== 'crosshair') {
    fail(`the pointer of a pen is ${await pointerOf(page)}`);
  }
  const titles = await page.locator('#toolbox [data-way]').evaluateAll(list => list.map(way => way.title));
  /* a way says its key and, where a gesture of it is not to be seen, how it is made */
  const select =
    'Select (V). Click an object to select it, drag it to move it, and drag over the empty drawing to select with a frame';
  if (!same(titles.slice(0, 3), [select, 'Pen (P)', 'Pencil'])) {
    fail(`the ways say ${JSON.stringify(titles)}`);
  }

  /* a click chooses, and only one is chosen */
  await chooseWay(page, 'marker');
  if ((await pointerOf(page)) !== 'crosshair') {
    fail(`the pointer of a marker is ${await pointerOf(page)}`);
  }
  /* Enter chooses the way that has the focus */
  await page.locator('#toolbox [data-way="select"]').focus();
  await page.keyboard.press('Enter');
  await shows('the way after Enter on Select', () => wayOf(page), 'select');
  await shows('the way the Toolbox marks after Enter', () => pressed(page), ['select']);
  if ((await pointerOf(page)) !== 'default') {
    fail(`the pointer of Select is ${await pointerOf(page)}`);
  }
  /* a way is not dragged: nothing follows the pointer, nothing is added, and no other way is chosen */
  const were = await objectsOf(page);
  const room = await roomOf(page);
  const from = await page.locator('#toolbox [data-way="brush"]').boundingBox();
  await page.mouse.move(from.x + 20, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(from.x - 30, from.y + 30, { steps: 3 });
  await page.mouse.move(room.x + room.width / 2, room.y + room.height / 2, { steps: 4 });
  if (await page.locator('.tx-ghost').count()) {
    fail('a way to work is dragged from the Toolbox');
  }
  if (await page.locator('#doc.tx-over').count()) {
    fail('the document area shows that it takes a way to work');
  }
  await page.mouse.up();
  await page.locator('#toolbox [data-way="brush"]').dblclick();
  await shows('the way after a double click on Brush', () => wayOf(page), 'brush');
  if ((await objectsOf(page)) !== were) {
    fail('a way to work added something to the document');
  }
  if (await page.locator('.toast').count()) {
    fail('choosing a way gives a message');
  }

  /* the keys, while the surface has the focus: V and P */
  await tool.locator('#sc-surface').focus();
  await page.keyboard.press('v');
  await shows('the way after V', () => wayOf(page), 'select');
  await page.keyboard.press('p');
  await shows('the way after P', () => wayOf(page), 'pen');
  await shows('the way the Toolbox marks after P', () => pressed(page), ['pen']);

  /* Shift held while the pointer is over the drawing chooses Select until it is let go, and then the pen again */
  const over = await roomOf(page);
  await page.mouse.move(over.x + over.width / 2, over.y + over.height / 2);
  await page.keyboard.down('Shift');
  await shows('the way while Shift is held over the drawing', () => wayOf(page), 'select');
  await shows('the way the Toolbox marks while Shift is held', () => pressed(page), ['select']);
  await page.keyboard.up('Shift');
  await shows('the way after Shift is let go', () => wayOf(page), 'pen');
  /* a way chosen in the Toolbox while Shift is held stays chosen */
  await page.keyboard.down('Shift');
  await shows('the way while Shift is held again', () => wayOf(page), 'select');
  await page.locator('#toolbox [data-way="marker"]').click();
  await page.keyboard.up('Shift');
  await shows('the way chosen in the Toolbox while Shift was held', () => wayOf(page), 'marker');
  /* with the pointer elsewhere Shift chooses nothing */
  await page.keyboard.down('Shift');
  await page.waitForTimeout(100);
  if ((await wayOf(page)) !== 'marker') {
    fail('Shift held with the pointer away from the drawing chose another way');
  }
  await page.keyboard.up('Shift');
  await tool.locator('#sc-surface').focus();
  await page.keyboard.press('p');
  await shows('the way after P again', () => wayOf(page), 'pen');

  /* the Properties show what the chosen pen draws with, and the document with Select */
  await panel(page, 'properties');
  await shows('the sheet of the Properties with the pen chosen', () => sheetOf(page), 'Pen Draws next');
  const rows = await page
    .locator('[data-panel="properties"] .pr')
    .evaluateAll(list => list.map(row => row.firstElementChild.textContent.trim()));
  if (!same(rows, ['Stroke type', 'Size', 'Colour', 'Colour value'])) {
    fail(`the sheet of a pen has the rows ${JSON.stringify(rows)}`);
  }
  const choices = async label =>
    field(page, label).evaluate(list => [...list.options].map(option => option.textContent));
  if (!same(await choices('Stroke type'), ['Solid', 'Dashed', 'Dotted', 'Dash-dot'])) {
    fail(`the stroke types are ${JSON.stringify(await choices('Stroke type'))}`);
  }
  if (!same(await choices('Size'), ['1', '2', '3', '4', '6', '8', '12', '16', '24'])) {
    fail(`the sizes are ${JSON.stringify(await choices('Size'))}`);
  }
  const palette = await field(page, 'Colour')
    .locator('.sw')
    .evaluateAll(list => list.map(swatch => [swatch.dataset.sw, swatch.getAttribute('aria-pressed')]));
  if (
    !same(
      palette,
      COLOURS.map(colour => [colour, String(colour === 'ink')]),
    )
  ) {
    fail(`the palette of a pen is ${JSON.stringify(palette)}`);
  }
  /* every colour of the palette shows as a colour of its own, and none as the ground of the sheet */
  const shown = await field(page, 'Colour')
    .locator('.sw')
    .evaluateAll(list => list.map(swatch => getComputedStyle(swatch).backgroundColor));
  if (new Set(shown).size !== COLOURS.length || shown.some(colour => !/^(rgb|color|oklch)/.test(colour))) {
    fail(`the palette shows as ${JSON.stringify(shown)}`);
  }
  /* [ and ] make the pen a size narrower and wider */
  await tool.locator('#sc-surface').focus();
  await page.keyboard.press(']');
  await shows('the size after ]', () => field(page, 'Size').inputValue(), '3');
  await page.keyboard.press('[');
  await page.keyboard.press('[');
  await shows('the size after [ twice', () => field(page, 'Size').inputValue(), '1');
  await page.keyboard.press('[');
  await shows('the size after [ at the smallest', () => field(page, 'Size').inputValue(), '1');
  await page.keyboard.press(']');
  /* each pen has what it draws with: the highlighter is yellow, and the pen is as it was left */
  await chooseWay(page, 'highlighter');
  await panel(page, 'properties');
  await shows('the sheet with the highlighter chosen', () => sheetOf(page), 'Highlighter Draws next');
  await shows(
    'the colour of the highlighter',
    () => field(page, 'Colour').locator('.sw.on').getAttribute('data-sw'),
    'yellow',
  );
  await chooseWay(page, 'pen');
  await panel(page, 'properties');
  await shows('the size of the pen after another pen was chosen', () => field(page, 'Size').inputValue(), '2');
  /* with Select the Properties show the document */
  await tool.locator('#sc-surface').focus();
  await page.keyboard.press('v');
  await shows('the name the Properties show with Select', () => page.locator('#p-name').inputValue(), name);
  await page.keyboard.press('p');
  await shows('the sheet after P', () => sheetOf(page), 'Pen Draws next');
  if (await page.locator('.toast').count()) {
    fail('choosing a way gives a message');
  }
}

/* Draws (FR-010 to FR-014): a stroke follows the pointer and stays where it was drawn, as one object of the document;
   each pen type, each stroke type, three sizes, a colour of the palette and a colour by its value; a dot; Space and a
   drag move the surface and draw nothing; Escape gives a stroke up; a stroke drawn zoomed in is kept in the units of
   the drawing; one finger draws and two zoom and move; the look of a stroke is changed afterwards; and Undo takes
   each back. read gives the file of the document where it is one: each stroke is one added line of it within a
   second. The document holds nothing when the walk starts, and nothing when it ends. */
export async function draws(page, { read } = {}) {
  const tool = page.locator('#doc .tool');
  const live = () => tool.locator('#sc-live').getAttribute('d');
  const text = async () => (read ? await read() : '');
  const began = await text();
  if (await objectsOf(page)) {
    fail('the document holds something before anything is drawn');
  }
  const once = await drawnOnce(page);
  /* the lines of the file once it has as many as the document holds objects, within a second of the gesture */
  const written = async (count, what) =>
    read
      ? shows(
          `the lines of the file after ${what}`,
          async () => linesOf(await read()),
          lines => lines.length === count,
          1000,
        )
      : [];
  await page.locator('#sc-fit').click();
  await shows('the zoom the walk draws at', () => zoomSaid(page), '100%');
  const room = await roomOf(page);

  /* ---- a stroke follows the pointer, and stays where it was drawn ---- */
  await chooseWay(page, 'pen');
  let following;
  await drag(
    page,
    [
      [100, 100],
      [160, 140],
      [220, 100],
      [280, 150],
    ],
    async () => {
      following = await tool.locator('#sc-live').evaluate(path => {
        const box = path.getBoundingClientRect();
        return { d: path.getAttribute('d'), box: [box.left, box.top, box.right, box.bottom].map(Math.round) };
      });
      if (await objectsOf(page)) {
        fail('a stroke is in the document before the pointer is let go');
      }
    },
  );
  if (!/^M[\d.]+ [\d.]+Q/.test(following.d)) {
    fail(`what follows the pointer is drawn as "${following.d}"`);
  }
  let strokes = await oneMore(page, 0, 'a drag with the pen');
  if ((await live()) !== '') {
    fail(`what followed the pointer still shows: ${await live()}`);
  }
  const [first] = strokes;
  if (!same([first.pen, first.dash, first.colour, first.width], ['pen', 'solid', 'var(--fg)', 2])) {
    fail(`the first stroke is drawn as ${JSON.stringify(first)}`);
  }
  if (first.box.some((edge, at) => Math.abs(edge - following.box[at]) > 3)) {
    fail(`the stroke is at ${first.box} where it was drawn at ${following.box}`);
  }
  const expected = [room.x + 100, room.y + 100, room.x + 280, room.y + 150];
  if (first.box.some((edge, at) => Math.abs(edge - expected[at]) > 4)) {
    fail(`the stroke is at ${first.box} where the pointer went over ${expected.map(Math.round)}`);
  }
  let lines = await written(1, 'the first stroke');
  if (read) {
    const said =
      /^ {2}- \{ id: [0-9a-z]{25}, type: stroke, order: 1, x: ([\d.]+), y: ([\d.]+), width: ([\d.]+), height: ([\d.]+), points: \[([\d., ]+)\] \}$/.exec(
        lines[0],
      );
    if (!said) {
      fail(`the line of the first stroke is: ${lines[0]}`);
    }
    const numbers = said[5].split(', ');
    if (numbers.length % 2 || numbers.length < 4 || numbers.length > 40) {
      fail(`a stroke over four places is kept as ${numbers.length / 2} points`);
    }
    if (numbers.some(number => !/^\d+(\.\d)?$/.test(number))) {
      fail(`a point is finer than a tenth: ${said[5]}`);
    }
    if (!near(Number(said[3]), 180, 2) || !near(Number(said[4]), 50, 2)) {
      fail(`the box of the first stroke is ${said[3]} by ${said[4]}`);
    }
    if ((await read()).replace(lines[0] + '\n', '').replace('objects:\n', '') !== began) {
      fail('the first stroke changed more of the file than its own line');
    }
  }
  if (await page.locator('.toast').count()) {
    fail(`drawing gives a message: ${await page.locator('.toast').innerText()}`);
  }

  /* ---- each pen type ---- */
  const drawn = [first];
  let at = 0;
  const line = async (what, check) => {
    at++;
    const y = 170 + at * 14;
    await tool.locator('#sc-surface').hover({ position: { x: 5, y: 5 } });
    await drag(page, [
      [80, y],
      [200, y + 6],
      [330, y],
    ]);
    strokes = await oneMore(page, drawn.length, what);
    const known = new Set(drawn.map(stroke => stroke.id));
    const made = strokes.find(stroke => !known.has(stroke.id));
    drawn.push(made);
    lines = await written(drawn.length, what);
    const said = lines.find(one => idOf(one) === made.id) ?? '';
    if (read && !said) {
      fail(`the file has no line for the stroke of ${what}: ${made.id}`);
    }
    check(made, said, strokes);
    return made;
  };
  for (const pen of ['pencil', 'brush', 'marker', 'highlighter']) {
    await chooseWay(page, pen);
    await line(`a drag with the ${pen}`, (made, said, all) => {
      if (made.pen !== pen) {
        fail(`a stroke drawn with the ${pen} is a ${made.pen}`);
      }
      if (read && !said.includes(`, pen: ${pen}, `)) {
        fail(`the line of a ${pen} stroke: ${said}`);
      }
      if (pen === 'brush') {
        if (!made.outline) {
          fail('a brush stroke is no outline');
        }
        if (read && !/, widths: \[[\d., ]+\] \}$/.test(said)) {
          fail(`a brush stroke has no widths: ${said}`);
        }
      } else if (read && said.includes('widths')) {
        fail(`a ${pen} stroke has widths: ${said}`);
      }
      /* a highlighter lies under everything, and every other stroke over everything */
      const place = all.findIndex(stroke => stroke.id === made.id);
      if (pen === 'highlighter' ? place !== 0 : place !== all.length - 1) {
        fail(`a ${pen} stroke lies at ${place} of ${all.length}`);
      }
      if (pen === 'highlighter' && read && !said.includes(', order: 0, ')) {
        fail(`the order of a highlighter: ${said}`);
      }
    });
  }
  /* ---- each stroke type, three sizes, a colour of the palette and a colour by its value ---- */
  await chooseWay(page, 'pen');
  await panel(page, 'properties');
  for (const dash of ['dashed', 'dotted', 'dash-dot']) {
    await field(page, 'Stroke type').selectOption(dash);
    await line(`a ${dash} stroke`, (made, said) => {
      if (made.dash !== dash || !made.dashes) {
        fail(`a ${dash} stroke is drawn as ${JSON.stringify(made)}`);
      }
      if (read && !said.includes(`, dash: ${dash}, `)) {
        fail(`the line of a ${dash} stroke: ${said}`);
      }
    });
  }
  await field(page, 'Stroke type').selectOption('solid');
  for (const size of [1, 8, 24]) {
    await field(page, 'Size').selectOption(String(size));
    await line(`a stroke of size ${size}`, (made, said) => {
      if (made.width !== size || made.dashes) {
        fail(`a stroke of size ${size} is drawn as ${JSON.stringify(made)}`);
      }
      if (read && !said.includes(`, size: ${size}, `)) {
        fail(`the line of a stroke of size ${size}: ${said}`);
      }
    });
  }
  await field(page, 'Size').selectOption('2');
  await field(page, 'Colour').locator('[data-sw="red"]').click();
  await shows(
    'the colour that is picked',
    () => field(page, 'Colour').locator('.sw.on').getAttribute('data-sw'),
    'red',
  );
  await line('a red stroke', (made, said) => {
    if (made.colour !== 'var(--red)') {
      fail(`a red stroke is drawn in ${made.colour}`);
    }
    if (read && !said.includes(', colour: red, ')) {
      fail(`the line of a red stroke: ${said}`);
    }
  });
  await field(page, 'Colour value').fill('#12AB9F');
  await page.keyboard.press('Enter');
  await shows('the colour value the pen has', () => field(page, 'Colour value').inputValue(), '#12ab9f');
  if (await field(page, 'Colour').locator('.sw.on').count()) {
    fail('a colour by its value picks one of the palette');
  }
  await line('a stroke in a colour by its value', (made, said) => {
    if (made.colour !== '#12ab9f') {
      fail(`a stroke in #12ab9f is drawn in ${made.colour}`);
    }
    if (read && !said.includes(', colour: "#12ab9f", ')) {
      fail(`the line of a stroke in a colour by value: ${said}`);
    }
  });
  /* a value that is no colour is not taken, and says how one is written */
  await field(page, 'Colour value').fill('teal-ish');
  await page.keyboard.press('Enter');
  await page
    .locator('.toast, [data-panel="problems"] .prb > button', { hasText: '#rrggbb' })
    .waitFor({ state: 'attached' });
  await shows('the colour value after one that is none', () => field(page, 'Colour value').inputValue(), '#12ab9f');
  await field(page, 'Colour').locator('[data-sw="ink"]').click();
  await shows(
    'the colour that is picked again',
    () => field(page, 'Colour').locator('.sw.on').getAttribute('data-sw'),
    'ink',
  );

  /* ---- a click is a dot ---- */
  const before = drawn.length;
  await page.mouse.click(room.x + 420, room.y + 90);
  strokes = await oneMore(page, before, 'a click with the pen');
  const dot = strokes.find(stroke => !drawn.some(one => one.id === stroke.id));
  drawn.push(dot);
  lines = await written(drawn.length, 'a dot');
  if (read && !/, width: 0, height: 0, points: \[0, 0\] \}$/.test(lines.find(one => idOf(one) === dot.id))) {
    fail(`the line of a dot: ${lines.find(one => idOf(one) === dot.id)}`);
  }

  /* ---- Space and a drag move the surface and draw nothing; so does the right button ---- */
  const held = await viewOf(page);
  await tool.locator('#sc-surface').focus();
  await page.keyboard.down(' ');
  await shows('the pointer while Space is held', () => pointerOf(page), 'grab');
  await drag(page, [
    [300, 300],
    [360, 330],
  ]);
  await page.keyboard.up(' ');
  viewIs('a drag while Space is held', await viewOf(page), { x: held.x + 60, y: held.y + 30, k: held.k });
  await shows('the pointer after Space', () => pointerOf(page), 'crosshair');
  await page.mouse.move(room.x + 300, room.y + 300);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(room.x + 240, room.y + 270, { steps: 3 });
  await page.mouse.up({ button: 'right' });
  viewIs('a drag with the right button with a pen chosen', await viewOf(page), held);
  if ((await objectsOf(page)) !== drawn.length) {
    fail('moving the surface drew something');
  }

  /* ---- Escape gives up the stroke that is being drawn ---- */
  await drag(
    page,
    [
      [300, 320],
      [380, 340],
    ],
    () => page.keyboard.press('Escape'),
  );
  if ((await live()) !== '') {
    fail('a stroke that was given up still shows');
  }
  await page.waitForTimeout(300);
  if ((await objectsOf(page)) !== drawn.length) {
    fail('a stroke that was given up with Escape is in the document');
  }

  /* ---- zoomed in, a stroke is kept in the units of the drawing ---- */
  await page.locator('#sc-in').click();
  const zoomed = await viewOf(page);
  await line('a stroke drawn zoomed in', (made, said) => {
    if (!read) {
      return;
    }
    const box = /, x: ([-\d.]+), y: ([-\d.]+), width: ([\d.]+), height: ([\d.]+), /.exec(said);
    /* 250 pixels of the screen across, at the zoom */
    if (!near(Number(box[3]), 250 / zoomed.k, 2)) {
      fail(`a stroke of 250 px at ${zoomed.k} is ${box[3]} wide`);
    }
    if (!near(Number(box[1]), (80 - zoomed.x) / zoomed.k, 2)) {
      fail(`a stroke from 80 px at ${zoomed.k} is at ${box[1]}`);
    }
  });
  await page.locator('#sc-out').click();

  /* ---- a touch screen: one finger draws, two fingers zoom and move and draw nothing ---- */
  const touch = (events, places) =>
    tool.locator('#sc-surface').evaluate(
      (surface, { events, places }) => {
        const box = surface.getBoundingClientRect();
        for (const [type, pointerId, place] of events) {
          const [x, y] = places[place];
          surface.dispatchEvent(
            new PointerEvent(type, {
              pointerId,
              pointerType: 'touch',
              isPrimary: pointerId === 21,
              button: type === 'pointermove' ? -1 : 0,
              buttons: type === 'pointerup' ? 0 : 1,
              clientX: box.left + x,
              clientY: box.top + y,
              bubbles: true,
              cancelable: true,
            }),
          );
        }
      },
      { events, places },
    );
  const finger = { a: [90, 400], b: [200, 420], c: [320, 400], d: [420, 440] };
  await touch(
    [
      ['pointerdown', 21, 'a'],
      ['pointermove', 21, 'b'],
      ['pointermove', 21, 'c'],
      ['pointerup', 21, 'c'],
    ],
    finger,
  );
  strokes = await oneMore(page, drawn.length, 'a drag with one finger');
  drawn.push(strokes.find(stroke => !drawn.some(one => one.id === stroke.id)));
  lines = await written(drawn.length, 'a stroke of a finger');
  const pinched = await viewOf(page);
  await touch(
    [
      ['pointerdown', 21, 'a'],
      ['pointermove', 21, 'b'],
      ['pointerdown', 22, 'c'],
      ['pointermove', 22, 'd'],
      ['pointerup', 22, 'd'],
      ['pointerup', 21, 'b'],
    ],
    finger,
  );
  const after = await viewOf(page);
  const apart = Math.hypot(420 - 200, 440 - 420) / Math.hypot(320 - 200, 400 - 420);
  if (!near(after.k, pinched.k * apart, pinched.k * apart * 0.01)) {
    fail(`two fingers that go ${apart.toFixed(2)} times as far apart zoom from ${pinched.k} to ${after.k}`);
  }
  if ((await live()) !== '') {
    fail('a stroke that a second finger gave up still shows');
  }
  await page.waitForTimeout(300);
  if ((await objectsOf(page)) !== drawn.length) {
    fail('two fingers drew something');
  }
  await page.locator('#sc-fit').click();

  /* ---- the look of a stroke is changed afterwards: Select marks it, and the Properties change it ---- */
  await tool.locator('#sc-surface').focus();
  await page.keyboard.press('v');
  await shows('the way after V', () => wayOf(page), 'select');
  const fitted = await viewOf(page);
  const target = (await strokesOf(page)).find(stroke => stroke.id === first.id);
  /* the first stroke went through the place 160, 140 of the drawing */
  const [hitX, hitY] = [room.x + fitted.x + 160 * fitted.k, room.y + fitted.y + 140 * fitted.k];
  await page.mouse.click(hitX, hitY + 2);
  await shows('the stroke that is marked', () => tool.locator('.sc-marked').getAttribute('data-marks'), first.id);
  await panel(page, 'properties');
  await shows('the sheet of a marked stroke', () => sheetOf(page), 'Stroke Pen');
  const rows = await page
    .locator('[data-panel="properties"] .pr')
    .evaluateAll(list => list.map(row => row.firstElementChild.textContent.trim()));
  if (!same(rows, ['Pen type', 'Stroke type', 'Size', 'Colour', 'Colour value'])) {
    fail(`the sheet of a stroke has the rows ${JSON.stringify(rows)}`);
  }
  const others = (await text()).split('\n').filter(one => idOf(one) !== first.id);
  const looked = async (label, set, what, check) => {
    await set();
    const is = await shows(
      `the first stroke after ${what}`,
      async () => (await strokesOf(page)).find(stroke => stroke.id === first.id),
      check,
    );
    await shows(
      `the stroke that is marked after ${what}`,
      () => tool.locator('.sc-marked').getAttribute('data-marks'),
      first.id,
    );
    return is;
  };
  await looked(
    'Pen type',
    () => field(page, 'Pen type').selectOption('marker'),
    'another pen type',
    is => is?.pen === 'marker' && is.width === 5,
  );
  await shows('the sheet of the stroke as a marker', () => sheetOf(page), 'Stroke Marker');
  await looked(
    'Stroke type',
    () => field(page, 'Stroke type').selectOption('dotted'),
    'another stroke type',
    is => is?.dash === 'dotted',
  );
  await looked(
    'Size',
    () => field(page, 'Size').selectOption('8'),
    'another size',
    is => is?.width === 20,
  );
  await looked(
    'Colour',
    () => field(page, 'Colour').locator('[data-sw="green"]').click(),
    'another colour',
    is => is?.colour === 'var(--green)',
  );
  if (read) {
    const now = await shows(
      'the line of the stroke that was given another look',
      async () => (await read()).split('\n').find(one => idOf(one) === first.id),
      one => /, pen: marker, dash: dotted, size: 8, colour: green, points: \[/.test(one ?? ''),
      1000,
    );
    /* its place, its box and its points are as they were, and no other line differs */
    const cut = one => one.replace(/, (pen|dash|size|colour): [^,]+/g, '');
    if (cut(now) !== cut(lines.find(one => idOf(one) === first.id))) {
      fail(`a look changed more than the look: ${now}`);
    }
    if (
      !same(
        (await read()).split('\n').filter(one => idOf(one) !== first.id),
        others,
      )
    ) {
      fail('a look that was changed changed another line of the file');
    }
  }
  /* it lies where it lay: the look of a stroke does not change its place in the order */
  const places = (await strokesOf(page)).map(stroke => stroke.id);
  if (
    !same(
      places,
      strokes.map(stroke => stroke.id),
    )
  ) {
    fail('a look that was changed changed which stroke lies over which');
  }
  /* a click on the empty surface marks nothing, and the Properties show the document again */
  await page.mouse.click(room.x + room.width - 30, room.y + 30);
  await shows('how many strokes are marked after a click beside them', () => tool.locator('.sc-marked').count(), 0);
  await page.locator('#p-name').waitFor();
  if (target.box.some(edge => !Number.isFinite(edge))) {
    fail('the first stroke has no box');
  }

  /* ---- Undo takes back each look and each stroke, and Redo brings one back; the history says what each was ---- */
  await tool.locator('#sc-surface').focus();
  const said = what =>
    page
      .locator('.toast, [data-panel="problems"] .prb > button', { hasText: what })
      .first()
      .waitFor({ state: 'attached', timeout: 3000 })
      .catch(() => fail(`the history does not say "${what}"`));
  for (const [what, check] of [
    ['the colour', is => is?.colour === 'var(--fg)'],
    ['the size', is => is?.width === 5],
    ['the stroke type', is => is?.dash === 'solid'],
    ['the pen type', is => is?.pen === 'pen' && is.width === 2],
  ]) {
    await page.keyboard.press('Control+z');
    await said('Undid: Change stroke');
    await shows(
      `the first stroke after Undo of ${what}`,
      async () => (await strokesOf(page)).find(stroke => stroke.id === first.id),
      check,
    );
  }
  if (read) {
    await shows(
      'the file after the looks were taken back',
      async () => linesOf(await read()),
      now => same(now, lines),
      1000,
    );
  }
  for (let left = drawn.length - 1; left >= 0; left--) {
    await page.keyboard.press('Control+z');
    await said('Undid: Draw stroke');
    await shows(`how many objects are left after Undo`, () => objectsOf(page), left);
  }
  if (await tool.locator('#sc-plane > [data-el]').count()) {
    fail('something is drawn after every stroke was taken back');
  }
  if (read) {
    await shows('the file after everything was taken back', () => read(), began, 1000);
  }
  await page.keyboard.press('Control+y');
  await said('Redid: Draw stroke');
  await shows('how many objects there are after Redo', () => objectsOf(page), 1);
  const again = await strokesOf(page);
  if (again[0].id !== first.id || again[0].colour !== 'var(--fg)') {
    fail(`Redo brings back ${JSON.stringify(again[0])}`);
  }
  if (read) {
    await shows(
      'the file after Redo',
      async () => linesOf(await read()),
      now => same(now, [lines.find(one => idOf(one) === first.id)]) || now.length === 1,
      1000,
    );
  }
  await page.keyboard.press('Control+z');
  await shows('how many objects are left after the last Undo', () => objectsOf(page), 0);
  if (read) {
    await shows('the file at the end', () => read(), began, 1000);
  }
  await page.keyboard.press('p');
  await once('drawing, changing and taking back');
}

/* A stroke that is being drawn is not lost (FR-036): it ends where it is when the window loses the focus, and when the
   document is left for another of its views, and is one stroke of the document, written as any other; letting the
   button go afterwards draws nothing more. read gives the file of the document where there is one. */
export async function unfinished(page, { read } = {}) {
  const tool = page.locator('#doc .tool');
  await tool.locator('#sc-surface').focus();
  await page.keyboard.press('p');
  const were = await objectsOf(page);
  const room = await roomOf(page);
  const begin = async y => {
    await page.mouse.move(room.x + 120, room.y + y);
    await page.mouse.down();
    await page.mouse.move(room.x + 200, room.y + y + 30, { steps: 4 });
    await page.mouse.move(room.x + 280, room.y + y, { steps: 4 });
    if (!(await tool.locator('#sc-live').getAttribute('d'))) {
      fail('no line shows while a stroke is drawn');
    }
  };
  /* the window loses the focus with the button down */
  await begin(120);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const [stroke] = (await oneMore(page, were, 'the window lost the focus')).slice(-1);
  if (stroke.pen !== 'pen') {
    fail(`the stroke the window left is ${JSON.stringify(stroke)}`);
  }
  if (await tool.locator('#sc-live').getAttribute('d')) {
    fail('a line is still being drawn after the window lost the focus');
  }
  await page.mouse.move(room.x + 330, room.y + 190, { steps: 3 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  if ((await objectsOf(page)) !== were + 1) {
    fail('letting the button go after the window lost the focus drew a stroke');
  }
  if (read) {
    await shows(
      'how many lines the file has after the window lost the focus',
      async () => linesOf(await read()).length,
      were + 1,
      1000,
    );
  }
  /* the document is left for its text with the button down */
  await begin(240);
  await page.keyboard.press('Alt+c');
  await page.locator('#doc .code').waitFor();
  await page.mouse.up();
  if (read) {
    await shows(
      'how many lines the file has after the document was left',
      async () => linesOf(await read()).length,
      were + 2,
      1000,
    );
  }
  await page.locator('[data-dm="diagram"]').click();
  await tool.locator('#sc-surface').waitFor();
  await shows(
    'how many objects the document holds after it was left with a stroke begun',
    () => objectsOf(page),
    were + 2,
  );
  if (await page.locator('.toast').count()) {
    fail(`a stroke that was left says: ${await page.locator('.toast').allInnerTexts()}`);
  }
}

/* A document that cannot be changed (the edge case of a read-only document): the Toolbox says why and offers no way
   to work, the pointer is the hand, and a drag moves the surface and draws nothing. */
export async function offersNothing(page, why) {
  const tool = page.locator('#doc .tool');
  await panel(page, 'toolbox');
  await shows(
    'why the Toolbox offers nothing',
    async () => (await page.locator('#toolbox .tx-lock').innerText()).trim(),
    why,
  );
  const open = await page.locator('#toolbox [data-way]:not(:disabled)').count();
  if (open) {
    fail(`${open} ways to work are offered on a document that cannot be changed`);
  }
  if ((await pointerOf(page)) !== 'grab') {
    fail(`the pointer on a document that cannot be changed is ${await pointerOf(page)}`);
  }
  const [were, from] = [await objectsOf(page), await viewOf(page)];
  await drag(page, [
    [200, 200],
    [260, 230],
  ]);
  viewIs('a drag on a document that cannot be changed', await viewOf(page), {
    x: from.x + 60,
    y: from.y + 30,
    k: from.k,
  });
  await tool.locator('#sc-surface').focus();
  await page.keyboard.press('p');
  await page.mouse.click((await roomOf(page)).x + 50, (await roomOf(page)).y + 50);
  await page.waitForTimeout(300);
  if ((await objectsOf(page)) !== were) {
    fail('something was drawn on a document that cannot be changed');
  }
  if (await tool.locator('#sc-live').getAttribute('d')) {
    fail('a stroke follows the pointer on a document that cannot be changed');
  }
  await page.locator('#sc-fit').click();
}
