/* A Scribbles document as a person sees it and moves over it (spec 100, user story 1), made on a document that is
   open in the page. The showcase and a clone make the same gestures, so they are written once: `handWritten` reads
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

const fail = what => {
  throw new Error(what);
};
const same = (one, other) => JSON.stringify(one) === JSON.stringify(other);
const near = (one, other, by = 0.01) => Math.abs(one - other) <= by;
/* waits until the page shows something as it is expected, and says what it shows where it does not */
async function shows(what, now, expected, within = 3000) {
  const until = Date.now() + within;
  for (;;) {
    const is = await now();
    if (typeof expected === 'function' ? expected(is) : same(is, expected)) return is;
    if (Date.now() > until)
      fail(
        `${what}: ${JSON.stringify(is)}${typeof expected === 'function' ? '' : ` where ${JSON.stringify(expected)} was expected`}`,
      );
    await new Promise(next => setTimeout(next, 25));
  }
}

/* where the surface is and how far it is zoomed, as the page says it on the one element that carries both */
const viewOf = page =>
  page.locator('#sc-plane').evaluate(plane => {
    const said = /^translate\((-?[\d.]+) (-?[\d.]+)\) scale\((-?[\d.e-]+)\)$/.exec(plane.getAttribute('transform'));
    return said ? { x: Number(said[1]), y: Number(said[2]), k: Number(said[3]) } : plane.getAttribute('transform');
  });
const zoomSaid = async page => (await page.locator('#sc-z').textContent()).trim();
const roomOf = page => page.locator('#sc-surface').boundingBox();
/* a view that is another one by what a gesture was to do to it */
const viewIs = (what, is, expected) => {
  if (!near(is.x, expected.x, 0.6) || !near(is.y, expected.y, 0.6) || !near(is.k, expected.k, expected.k * 0.005))
    fail(`${what}: the surface is at ${JSON.stringify(is)} where ${JSON.stringify(expected)} was expected`);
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
  const drawn = await tool.locator('#sc-plane > [data-el]').evaluateAll(list =>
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
  )
    fail(`the objects are not drawn once each from the lowest to the highest: ${drawn.map(object => object.id)}`);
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
    if (!same([is.type, is.pen, is.dash], ['stroke', stroke.pen, stroke.dash]))
      fail(`${what} says it is ${JSON.stringify([is.type, is.pen, is.dash])}`);
    if (is.placed !== `translate(${stroke.x} ${stroke.y})`) fail(`${what} is placed by ${is.placed}`);
    if (!is.seen) fail(`${what} takes no room on the page`);
    if (look.outline) {
      /* a brush is an outline that is filled, as wide as its points say; with a stroke type it shows through a mask
         of dashes along its middle */
      if (is.line || !is.outline) fail(`${what} is a line and no filled outline`);
      if (!same([is.outline.colour, is.outline.line], [colour, 'none']))
        fail(`${what} is filled with ${is.outline.colour} and lined with ${is.outline.line}, where ${colour} fills it`);
      if (!/^M[-\d. ]+(Q[-\d. ]+)+L[-\d. ]+A[-\d. ]+(Q[-\d. ]+)+L[-\d. ]+A[-\d. ]+Z$/.test(is.outline.d))
        fail(`${what} is no closed outline of two sides and two round ends: ${is.outline.d.slice(0, 80)}`);
      const masked = is.mask && [is.mask.used, is.mask.dashes, is.mask.ends];
      const expected =
        stroke.dash === 'solid' ? null : [`url(#${is.mask?.id})`, dashesOf(stroke.dash, width, 'butt'), 'butt'];
      if (!same(masked, expected) || (is.mask && is.mask.id !== `sc-dash-${stroke.id}`))
        fail(`${what} shows through ${JSON.stringify(is.mask)}, where ${JSON.stringify(expected)} was expected`);
      continue;
    }
    if (!is.line) fail(`${what} is no line`);
    const { line } = is;
    if (!/^M0 [\d.]+(Q[-\d. ]+){22}L220 [\d.]+$/.test(line.d))
      fail(`${what} is no smooth curve through its 24 points: ${line.d.slice(0, 80)}`);
    if (!near(line.width, width, 1e-6)) fail(`${what} is ${line.width} wide, where a size of ${SIZE} is ${width}`);
    const said = [line.colour, line.fill, line.ends, line.dashes, Math.round(line.opacity * 100) / 100];
    const expected = [colour, 'none', look.ends, dashesOf(stroke.dash, width, look.ends), look.opacity];
    if (!same(said, expected))
      fail(`${what} is drawn as ${JSON.stringify(said)}, where ${JSON.stringify(expected)} was expected`);
  }
  /* one point is a dot: a line of no length with round ends, which a browser draws as a dot and gives no box, and
     for a brush a circle as wide as its size */
  const [dot, blot, turned, under] = ['d000000001', 'd000000002', 'd000000003', 'd000000004'].map(id => byId.get(id));
  if (!same([dot.line?.d, dot.line?.ends, dot.line?.width], ['M0 0L0 0', 'round', 12]))
    fail(`a stroke of one point is no dot: ${JSON.stringify(dot)}`);
  if (blot.outline?.d !== 'M-6 0A6 6 0 1 0 6 0A6 6 0 1 0 -6 0Z' || !blot.seen)
    fail(`a brush stroke of one point is no circle of its size: ${JSON.stringify(blot.outline)}`);
  /* a stroke that is turned is turned about the middle of its box, and a colour that is no name is drawn as it is */
  if (!same([turned.placed, turned.line?.colour], ['translate(140 330) rotate(30 50 10)', '#ff00aa']))
    fail(`the turned stroke is placed by ${turned.placed} in ${turned.line?.colour}`);
  if (!same([under.pen, under.line?.width, under.line?.opacity], ['highlighter', 24, 0.35]))
    fail(`the highlighter under everything is drawn as ${JSON.stringify(under.line)}`);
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
  if (lost.length) fail(`drawn in the colour of the surface (${colours.ground}), or in none: ${JSON.stringify(lost)}`);
}

/* The surface of the document written by hand: it opens with everything in sight, the wheel zooms around the
   pointer, the controls zoom, say the zoom and bring everything back in sight, a drag with the left or the middle
   button and two fingers move it, and where it was left is kept for the document in this window and is not in its
   file. leave shows another document and this one again; again loads the page again and shows it. */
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
  if (first.k > 1) fail(`a document opens closer than 100%: ${first.k}`);
  if ((await inSight()).length) fail(`not in sight when the document is opened: ${await inSight()}`);
  await shows('what the controls say the zoom is', () => zoomSaid(page), `${Math.round(first.k * 100)}%`);
  const room = await roomOf(page);
  const [midX, midY] = [room.width / 2, room.height / 2];
  /* the drawing reaches as close to an edge as the margin, where it is not shown at 100% */
  if (first.k < 1) {
    const edges = await tool.locator('#sc-plane').evaluate((plane, surface) => {
      const [box, around] = [plane.getBoundingClientRect(), document.querySelector(surface).getBoundingClientRect()];
      return [box.left - around.left, box.top - around.top, around.right - box.right, around.bottom - box.bottom];
    }, '#sc-surface');
    if (!(Math.min(...edges) >= 8 && Math.min(...edges) <= 40))
      fail(`a drawing that is fitted is ${Math.min(...edges).toFixed(0)} px from the nearest edge`);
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
  if (!near(before.x, after.x, 1) || !near(before.y, after.y, 1))
    fail(
      `the wheel does not zoom around the pointer: ${JSON.stringify(before)} was under it, and ${JSON.stringify(after)} is`,
    );
  await shows('what the controls say after the wheel', () => zoomSaid(page), `${Math.round(closer.k * 100)}%`);
  await page.mouse.wheel(0, 240);
  await shows(
    'the zoom after the wheel was turned back',
    () => viewOf(page),
    view => near(view.k, first.k, first.k * 0.01),
  );

  /* ---- the controls: +, − and Fit ---- */
  await tool.locator('#sc-fit').click();
  viewIs('Fit after the wheel', await viewOf(page), first);
  await tool.locator('#sc-in').click();
  const into = await viewOf(page);
  if (!(into.k > first.k)) fail(`+ does not zoom in: ${into.k} after ${first.k}`);
  /* the controls zoom around the middle of the surface */
  const [middle, stays] = [under(first, midX, midY), under(into, midX, midY)];
  if (!near(middle.x, stays.x, 1) || !near(middle.y, stays.y, 1))
    fail('+ does not zoom around the middle of the surface');
  await shows('what the controls say after +', () => zoomSaid(page), `${Math.round(into.k * 100)}%`);
  await tool.locator('#sc-out').click();
  viewIs('− after +', await viewOf(page), first);
  /* as far out and as far in as a drawing goes, where the control that goes further is not in use */
  await page.mouse.move(room.x + midX, room.y + midY);
  for (let turns = 0; turns < 40 && (await viewOf(page)).k > 0.1; turns++) await page.mouse.wheel(0, 600);
  await shows('how far out the surface zooms', () => zoomSaid(page), '10%');
  if (!(await tool.locator('#sc-out').isDisabled())) fail('− is in use at 10%');
  for (let turns = 0; turns < 60 && (await viewOf(page)).k < 8; turns++) await page.mouse.wheel(0, -600);
  await shows('how far in the surface zooms', () => zoomSaid(page), '800%');
  if (!(await tool.locator('#sc-in').isDisabled())) fail('+ is in use at 800%');
  await tool.locator('#sc-fit').click();
  viewIs('Fit after the limits', await viewOf(page), first);

  /* ---- a drag moves the surface: with the left button, and with the middle one ---- */
  for (const [button, byX, byY] of [
    ['left', 90, 40],
    ['middle', -60, 70],
  ]) {
    const from = await viewOf(page);
    await page.mouse.move(room.x + midX, room.y + midY);
    await page.mouse.down({ button });
    await page.mouse.move(room.x + midX + byX / 2, room.y + midY + byY / 2, { steps: 2 });
    if (!(await tool.locator('#sc.pan').count())) fail(`the surface does not show that the ${button} button moves it`);
    await page.mouse.move(room.x + midX + byX, room.y + midY + byY, { steps: 2 });
    await page.mouse.up({ button });
    viewIs(`a drag with the ${button} button`, await viewOf(page), { x: from.x + byX, y: from.y + byY, k: from.k });
    if (await tool.locator('#sc.pan').count())
      fail(`the surface still shows a drag after the ${button} button was let go`);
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
  if (!near(pinched.k, from.k * apart, from.k * apart * 0.01))
    fail(`two fingers that go ${apart.toFixed(2)} times as far apart zoom from ${from.k} to ${pinched.k}`);
  const [between, now] = [
    under(from, midX, midY),
    under(pinched, (fingers.a[0] + fingers.b2[0]) / 2, (fingers.a[1] + fingers.b2[1]) / 2),
  ];
  if (!near(between.x, now.x, 1) || !near(between.y, now.y, 1))
    fail(`what was between two fingers is not between them after they moved: ${JSON.stringify([between, now])}`);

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
  if (read && (await read()) !== was) fail('zooming and moving the surface changed the file of the document');
  /* and Fit shows everything again */
  await tool.locator('#sc-fit').click();
  viewIs('Fit at the end', await viewOf(page), first);
  if ((await inSight()).length) fail(`not in sight after Fit: ${await inSight()}`);
}

/* The surface of a document that holds nothing: at 100%, from its origin, with its controls. */
export async function emptySurface(page) {
  const tool = page.locator('#doc .tool');
  await shows('how many objects an empty document draws', () => tool.locator('#sc').getAttribute('data-objects'), '0');
  await shows('where an empty document shows', () => viewOf(page), { x: 0, y: 0, k: 1 });
  await shows('what the controls say of an empty document', () => zoomSaid(page), '100%');
  if (await tool.locator('#sc-plane > *').count()) fail('an empty document draws something');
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
  )
    fail(`the row of views of a Scribbles document is ${JSON.stringify(ways)}`);
}
