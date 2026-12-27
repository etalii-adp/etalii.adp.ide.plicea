/* The texts of a Scribbles document (spec 100, user story 5, step 7), on a document that is open in the page and
   holds nothing. The online version and a clone make the same gestures, so they are written once: a label is typed where
   the surface is clicked, over two lines, and a memo in a box that is drawn, where what it says wraps; nothing is
   written while a text is typed, and leaving it is one command; every font, three sizes, every weight, italic, every
   alignment and a colour are chosen after the text was typed; a text is typed into again by a double click, with the
   caret where it was clicked, and by Enter; a label that is left saying nothing is gone; a memo that is made
   narrower is as high as its text needs; a shape and a line carry a text of their own, which goes where they go; an
   eraser takes no text; and the page asks no other site for anything. Where the document is a file, read gives what
   the file holds: a text that is typed is one line added, and one that is typed into again or written otherwise is
   its own line changed. */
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

/* where the label is clicked, the box of the memo that is drawn, where a memo is clicked, where the shape is let go
   and where the line that is on no shape is drawn: places of the drawing that are in sight in the smallest window a
   walk is made in */
const LABEL = [60, 60];
const MEMO = [
  [300, 40],
  [460, 140],
];
const CLICKED = [40, 230];
const SHAPE = [430, 290];
const LOOSE = [
  [280, 350],
  [540, 370],
];
const BESIDE = [250, 30];
const SAYS =
  'The meter sends a reading every fifteen minutes, and the charger asks for the last four before a session.';
const FONTS = [
  ['sans', 'Sans', 'sans-serif'],
  ['serif', 'Serif', 'serif'],
  ['mono', 'Monospace', 'monospace'],
  ['hand', 'Handwritten', 'cursive'],
  ['rounded', 'Rounded', 'sans-serif'],
];
const WEIGHTS = [
  ['light', 'Light', '300'],
  ['normal', 'Normal', '400'],
  ['semibold', 'Semibold', '600'],
  ['bold', 'Bold', '700'],
];
const ALIGNS = [
  ['left', 'Left', 'left'],
  ['centre', 'Centre', 'center'],
  ['right', 'Right', 'right'],
];
const TEXT_SIZES = ['10', '12', '14', '16', '20', '24', '32', '48', '64'];
const WRITTEN = ['Font', 'Text size', 'Weight', 'Italic', 'Alignment', 'Colour', 'Colour value'];

/* Walks writing texts on a scribble. */
export async function writes(page, { read } = {}) {
  const tool = page.locator('#doc .tool');
  const sc = tool.locator('#sc');
  if (await objectsOf(page)) {
    fail('the document holds something before anything is added');
  }
  const once = await drawnOnce(page);
  /* what the page asks for from here on: nothing of it may be of another site (FR-033) */
  const asked = [];
  const asks = request => asked.push(request.url());
  page.on('request', asks);
  /* a place of the drawing as a place of the page, wherever the surface is and however far it is zoomed */
  const at = async (x, y) => {
    const [view, room] = [await viewOf(page), await roomOf(page)];
    return [room.x + view.x + x * view.k, room.y + view.y + y * view.k];
  };
  const click = async (x, y) => page.mouse.click(...(await at(x, y)));
  const pull = async (places, meanwhile) => {
    await page.mouse.move(...(await at(...places[0])));
    await page.mouse.down();
    for (const place of places.slice(1)) {
      await page.mouse.move(...(await at(...place)), { steps: 6 });
    }
    await meanwhile?.();
    await page.mouse.up();
  };
  const holds = (what, count) =>
    shows(`how many objects the document holds after ${what}`, () => objectsOf(page), count);
  const settled = what =>
    shows(`how many objects wait to be written after ${what}`, () => sc.getAttribute('data-waiting'), '0');
  const selected = (what, count) =>
    shows(`how many objects are selected after ${what}`, () => sc.getAttribute('data-selected'), String(count));
  /* the texts that are drawn: what each says and how it is written, with its box in units of the drawing */
  const texts = async () => {
    const [view, room] = [await viewOf(page), await roomOf(page)];
    const found = await allOf(page, '#sc-plane [data-el] .sc-text', list =>
      list.map(words => {
        const of = words.closest('[data-el]');
        const [box, style] = [words.getBoundingClientRect(), getComputedStyle(words)];
        return {
          id: of.dataset.el,
          type: of.dataset.type,
          form: of.dataset.form,
          says: words.innerText,
          typed: words.classList.contains('typed'),
          font: words.dataset.font,
          family: style.fontFamily,
          size: style.fontSize,
          weight: style.fontWeight,
          slant: style.fontStyle,
          align: style.textAlign,
          colour: style.color,
          box: [box.left, box.top, box.right, box.bottom],
        };
      }),
    );
    return found.map(({ box, ...rest }) => ({
      ...rest,
      box: [
        (box[0] - room.x - view.x) / view.k,
        (box[1] - room.y - view.y) / view.k,
        (box[2] - room.x - view.x) / view.k,
        (box[3] - room.y - view.y) / view.k,
      ],
    }));
  };
  const textOf = async id => (await texts()).find(each => each.id === id);
  /* waits until a text is as it is expected, and answers it */
  const written = (what, id, expected) =>
    shows(
      `the text ${what}`,
      async () => {
        const { box: _box, ...rest } = (await textOf(id)) ?? {};
        return rest;
      },
      now => Object.entries(expected).every(([key, value]) => now[key] === value),
    ).then(() => textOf(id));
  /* A colour of the palette as a row of the Properties shows it. The sheet is drawn anew when a look is chosen, and a
     swatch that was taken out of the page meanwhile has no colour: it is asked until the one that shows answers. */
  const shade = (row, name) =>
    shows(
      `the colour ${name} as the row "${row}" shows it`,
      () =>
        field(page, row)
          .locator(`[data-sw="${name}"]`)
          .evaluate(swatch => getComputedStyle(swatch).backgroundColor)
          .catch(() => ''),
      colour => /^(rgb|color|oklch)/.test(colour),
    );
  const idsOf = () => page.locator('#sc-plane [data-el]').evaluateAll(list => list.map(each => each.dataset.el));
  const typing = () => sc.getAttribute('data-typing');
  const typed = what => shows(`whether a text is typed ${what}`, async () => (await typing()) !== null, true);
  const left = what => shows(`whether a text is typed ${what}`, async () => (await typing()) !== null, false);
  /* the element that is typed in has the focus */
  const focused = what =>
    shows(
      `whether the text that is typed has the focus ${what}`,
      () => page.evaluate(() => !!document.activeElement?.classList.contains('typed')),
      true,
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
  /* the line of an object once it is as expected; the other lines are the ones they were */
  const lineIs = async (what, id, expected, before) => {
    if (!read) {
      return [];
    }
    const lines = await shows(
      `the line of the object after ${what}, expected ${expected}`,
      async () => linesOf(await read()),
      now => (typeof expected === 'string' ? now.includes(expected) : now.some(line => expected.test(line))),
      1000,
    );
    const others = list => list.filter(line => idOf(line) !== id);
    if (before && !same(others(lines), others(before))) {
      fail(`after ${what} another line of the file changed than the one of the object`);
    }
    return lines;
  };
  const pointer = () => page.locator('#sc-surface').evaluate(surface => getComputedStyle(surface).cursor);
  const rows = () =>
    page
      .locator('[data-panel="properties"] .pr')
      .evaluateAll(list => list.map(row => row.firstElementChild.textContent.trim()));
  const choices = label => field(page, label).evaluate(list => [...list.options].map(option => option.textContent));
  const frame = () =>
    tool.locator('#sc-frame .sc-marked').evaluateAll(list =>
      list.map(rect => {
        const [x, y, width, height] = ['x', 'y', 'width', 'height'].map(name => Number(rect.getAttribute(name)));
        return [x, y, x + width, y + height];
      }),
    );
  /* the frame of what is selected is around a text, as far from it as a frame is */
  const framed = (what, id) =>
    shows(
      `the frame around the text ${what}`,
      async () => [await frame(), (await textOf(id))?.box],
      ([frames, box]) =>
        frames.length === 1 &&
        !!box &&
        frames[0].every((edge, index) => near(edge, box[index] + (index < 2 ? -4 : 4), 1)),
    );

  /* ---- a label and a memo are two ways of the Toolbox, after the lines (FR-009, FR-032) ---- */
  await panel(page, 'toolbox');
  const titles = Object.fromEntries(
    await page.locator('#toolbox [data-way]').evaluateAll(list => list.map(way => [way.dataset.way, way.title])),
  );
  if (!titles.label?.startsWith('Label (T). Click the surface and type')) {
    fail(`the label says: ${titles.label}`);
  }
  if (!titles.memo?.startsWith('Memo. Drag a box and type')) {
    fail(`the memo says: ${titles.memo}`);
  }
  await chooseWay(page, 'memo');
  await shows('the pointer of a memo', pointer, 'crosshair');
  await panel(page, 'properties');
  await shows('the sheet of the memo', () => sheetOf(page), 'Memo Writes next');
  await shows('what a memo is written with', rows, [...WRITTEN, 'Background', 'Background value']);
  await shows(
    'the background a memo has at first',
    () => field(page, 'Background').locator('.sw.on').getAttribute('data-sw'),
    'yellow',
  );
  /* the key T chooses the label, while the surface has the focus */
  await page.locator('#sc-surface').focus();
  await page.keyboard.press('t');
  await shows('the way after T', () => wayOf(page), 'label');
  await shows('the pointer of a label', pointer, 'text');
  await shows('the sheet of the label', () => sheetOf(page), 'Label Writes next');
  await shows('what a label is written with', rows, WRITTEN);
  if (
    !same(
      await choices('Font'),
      FONTS.map(font => font[1]),
    )
  ) {
    fail(`the fonts are ${await choices('Font')}`);
  }
  if (!same(await choices('Text size'), TEXT_SIZES)) {
    fail(`the sizes of a text are ${await choices('Text size')}`);
  }
  if (
    !same(
      await choices('Weight'),
      WEIGHTS.map(weight => weight[1]),
    )
  ) {
    fail(`the weights are ${await choices('Weight')}`);
  }
  if (
    !same(
      await choices('Alignment'),
      ALIGNS.map(align => align[1]),
    )
  ) {
    fail(`the alignments are ${await choices('Alignment')}`);
  }
  await shows('the font a label is written in at first', () => field(page, 'Font').inputValue(), 'sans');
  await shows('the size a label is written in at first', () => field(page, 'Text size').inputValue(), '16');
  /* [ and ] make the letters a size smaller and larger */
  await page.locator('#sc-surface').focus();
  await page.keyboard.press(']');
  await shows('the size of the letters after ]', () => field(page, 'Text size').inputValue(), '20');
  await page.keyboard.press('[');
  await shows('the size of the letters after [', () => field(page, 'Text size').inputValue(), '16');

  /* ---- a label is typed where the surface is clicked, over two lines (FR-032) ---- */
  await click(...LABEL);
  await typed('once the surface is clicked with the label');
  await focused('once the surface is clicked');
  await page.keyboard.type('North');
  await page.keyboard.press('Enter');
  await page.keyboard.type('and south');
  /* nothing is written while it is typed */
  if (await objectsOf(page)) {
    fail('a label is written while it is typed');
  }
  if (read && linesOf(await read()).length) {
    fail('the file holds a label while it is typed');
  }
  const fresh = await shows(
    'the label while it is typed',
    texts,
    now => now.length === 1 && now[0].typed && now[0].says.replace(/\n$/, '') === 'North\nand south',
  );
  /* its first line is where the surface was clicked: a line of sixteen is twenty high */
  if (!near(fresh[0].box[0], LABEL[0], 1) || !near(fresh[0].box[1], LABEL[1] - 10, 1)) {
    fail(`the label that is typed lies at ${fresh[0].box}`);
  }
  await page.keyboard.press('Escape');
  await left('after Escape');
  await holds('a label is typed', 1);
  await settled('a label is typed');
  const [label] = await idsOf();
  await written('that was typed', label, {
    type: 'text',
    form: 'label',
    says: 'North\nand south',
    typed: false,
    font: 'sans',
    size: '16px',
    weight: '400',
    slant: 'normal',
    align: 'left',
  });
  /* it is selected, with Select chosen, as a shape that is added is */
  await shows('the way after a label was typed', () => wayOf(page), 'select');
  await selected('a label was typed', 1);
  await framed('that was typed', label);
  let lines = await filed('a label is typed', 1);
  const first = `  - { id: ${label}, type: text, order: 1, x: 60, y: 50, text: "North\\nand south" }`;
  if (read && lines[0] !== first) {
    fail(`the line of the label is ${lines[0]}`);
  }
  await shows('the sheet of the label that is selected', () => sheetOf(page), 'Label Selected');
  await shows('what a label has of a look', rows, ['Colour', 'Colour value', ...WRITTEN.slice(0, 5)]);
  await undo('Add label');
  await holds('the label is undone', 0);
  await redo('Add label');
  await holds('the label is done again', 1);
  await click(...LABEL);
  await selected('the label is clicked', 1);

  /* ---- every font, three sizes, every weight, italic, every alignment and a colour, after it was typed (FR-033) ---- */
  for (const [font, , generic] of FONTS) {
    await field(page, 'Font').selectOption(font);
    const now = await written(`in the font ${font}`, label, { font });
    if (!now.family.endsWith(generic)) {
      fail(`the font ${font} is ${now.family}, which does not end in ${generic}`);
    }
    if (now.family.split(',').length < 3) {
      fail(`the font ${font} is ${now.family}, which is no list of fonts`);
    }
  }
  await field(page, 'Font').selectOption('hand');
  for (const size of ['12', '48', '24']) {
    await field(page, 'Text size').selectOption(size);
    await written(`with letters of ${size}`, label, { size: `${size}px` });
    /* the label is as large as it measures: the frame around it is where it is drawn */
    await framed(`with letters of ${size}`, label);
  }
  for (const [weight, , heavy] of WEIGHTS) {
    await field(page, 'Weight').selectOption(weight);
    await written(`with the weight ${weight}`, label, { weight: heavy });
  }
  await field(page, 'Italic').check();
  await written('that is italic', label, { slant: 'italic' });
  for (const [align, , css] of ALIGNS) {
    await field(page, 'Alignment').selectOption(align);
    await written(`aligned ${align}`, label, { align: css });
  }
  await field(page, 'Colour').locator('[data-sw="red"]').click();
  const red = await shade('Colour', 'red');
  await written('in red', label, {
    colour: red,
    font: 'hand',
    size: '24px',
    weight: '700',
    slant: 'italic',
    align: 'right',
  });
  await framed('written otherwise', label);
  /* it lies where it lay, and its line alone changed */
  const looked = `  - { id: ${label}, type: text, order: 1, x: 60, y: 50, text: "North\\nand south", font: hand, textSize: 24, weight: bold, italic: true, align: right, colour: red }`;
  lines = await lineIs('it is written otherwise', label, looked, lines);
  /* each choice is one command */
  await undo('Change label');
  await shows(
    'whether the label is red once its colour is undone',
    async () => (await textOf(label))?.colour === red,
    false,
  );
  await written('once the colour is undone', label, { slant: 'italic', align: 'right', weight: '700' });
  await redo('Change label');
  await written('once the colour is done again', label, { colour: red });

  /* ---- typed into again: by a double click, with the caret where it was clicked, and by Enter (FR-034) ---- */
  const lies = (await textOf(label)).box;
  /* the second line is the longer one, so it begins at the left side of the label */
  await page.mouse.dblclick(...(await at(lies[0] + 1, lies[3] - 8)));
  await typed('after a double click on the label');
  await focused('after a double click');
  await page.keyboard.type('here ');
  await shows(
    'what the label says while it is typed into',
    async () => (await textOf(label))?.says,
    'North\nhere and south',
  );
  /* nothing is written meanwhile */
  if (read && !linesOf(await read()).includes(looked)) {
    fail('the file changes while a label is typed into');
  }
  await page.keyboard.press('Escape');
  await left('after Escape');
  await written('that was typed into', label, { says: 'North\nhere and south', typed: false, colour: red });
  lines = await lineIs('it is typed into', label, looked.replace('and south', 'here and south'), lines);
  await selected('a label was typed into', 1);
  await framed('that was typed into', label);
  /* Enter types into what is selected alone, with the caret at the end; a press beside it leaves it and keeps what it
     says, and is nothing more */
  await page.keyboard.press('Enter');
  await typed('after Enter');
  await focused('after Enter');
  await page.keyboard.type('!');
  await click(...BESIDE);
  await left('after a press beside it');
  await written('that was typed into by Enter', label, { says: 'North\nhere and south!', typed: false });
  await selected('a press beside a text that is typed', 1);
  await shows('the way after a press beside a text that is typed', () => wayOf(page), 'select');
  lines = await lineIs('it is typed into by Enter', label, looked.replace('and south', 'here and south!'), lines);
  await undo('Edit label');
  await written('once what was typed is undone', label, { says: 'North\nhere and south' });
  await redo('Edit label');
  await written('once what was typed is done again', label, { says: 'North\nhere and south!' });
  /* a text that is left as it was is no command */
  await click(...(await textOf(label)).box.slice(0, 2).map(edge => edge + 6));
  await page.keyboard.press('Enter');
  await typed('after Enter once more');
  await page.keyboard.press('Escape');
  await left('after Escape');
  await undo('Edit label');
  await written('once the last typing is undone', label, { says: 'North\nhere and south' });
  await redo('Edit label');

  /* ---- a label that is left saying nothing is gone (FR-034) ---- */
  await page.keyboard.press('Enter');
  await typed('before the label is emptied');
  await focused('before the label is emptied');
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Escape');
  await left('after Escape');
  await holds('a label is left saying nothing', 0);
  await selected('a label is left saying nothing', 0);
  await filed('a label is left saying nothing', 0);
  await undo('Delete label');
  await holds('the label is back', 1);
  lines = await filed('the label is back', 1);
  /* a label that is started and left saying nothing is none, and no command */
  await chooseWay(page, 'label');
  await click(...BESIDE);
  await typed('once the surface is clicked with the label again');
  await page.keyboard.press('Escape');
  await left('after Escape');
  await holds('a label that says nothing is left', 1);
  await shows('the way after a label that says nothing', () => wayOf(page), 'label');

  /* ---- a memo is typed into a box that is drawn, and wraps what it says (FR-032) ---- */
  await chooseWay(page, 'memo');
  await pull(MEMO, async () => {
    const band = await tool
      .locator('#sc-band')
      .evaluate(rect => [rect.getAttribute('width'), rect.getAttribute('height')]);
    if (!same(band, ['160', '100'])) {
      fail(`the box of a memo that is drawn shows as ${band}`);
    }
  });
  await typed('once the box of a memo is drawn');
  await focused('once the box of a memo is drawn');
  if (Number(await tool.locator('#sc-band').getAttribute('width'))) {
    fail('the box that was drawn still shows');
  }
  const box = await tool
    .locator('#sc-typing [data-form="memo"] > foreignObject')
    .evaluate(rect => [rect.getAttribute('width'), rect.getAttribute('height')]);
  if (!same(box, ['160', '100'])) {
    fail(`the memo that is typed has a box of ${box}`);
  }
  await page.keyboard.type(SAYS);
  if ((await objectsOf(page)) !== 1) {
    fail('a memo is written while it is typed');
  }
  await page.keyboard.press('Escape');
  await left('after Escape');
  await holds('a memo is typed', 2);
  await settled('a memo is typed');
  const memo = (await idsOf()).find(id => id !== label);
  const noted = await written('of the memo', memo, {
    type: 'text',
    form: 'memo',
    says: SAYS,
    typed: false,
    size: '16px',
  });
  /* what it says wraps in its box: it is as wide as the box and several lines high, and the box is as high as it */
  if (!near(noted.box[0], 300, 0.6) || !near(noted.box[2], 460, 0.6)) {
    fail(`the text of the memo lies at ${noted.box}`);
  }
  const high = noted.box[3] - noted.box[1];
  if (!(high > 100)) {
    fail(`the text of the memo is ${high} high, which is not more than the box that was drawn`);
  }
  /* the background of a memo is that of the element that holds what it says, which fills its box */
  const NONE = 'rgba(0, 0, 0, 0)';
  const back = () =>
    tool.locator(`#sc-plane [data-el="${memo}"] > foreignObject`).evaluate(holder => {
      const words = holder.querySelector('.sc-text');
      return {
        width: Number(holder.getAttribute('width')),
        height: Number(holder.getAttribute('height')),
        fill: getComputedStyle(words).backgroundColor,
        fills: words.offsetHeight,
      };
    });
  await shows(
    'the box of the memo',
    back,
    now => now.width === 160 && near(now.height, high, 0.11) && now.fill !== NONE && near(now.fills, now.height, 1),
  );
  await shows('the way after a memo was typed', () => wayOf(page), 'select');
  await selected('a memo was typed', 1);
  await shows('the sheet of the memo that is selected', () => sheetOf(page), 'Memo Selected');
  await shows('what a memo has of a look', rows, [
    'Colour',
    'Colour value',
    'Background',
    'Background value',
    ...WRITTEN.slice(0, 5),
  ]);
  const held = (await back()).height;
  const memoLine = new RegExp(
    `^  - \\{ id: ${memo}, type: text, order: 2, x: 300, y: 40, width: 160, height: ${String(held).replace('.', '\\.')}, form: memo, fill: yellow, text: "${SAYS}" \\}$`,
  );
  lines = await lineIs('a memo is typed', memo, memoLine, lines);
  if (read && lines.length !== 2) {
    fail(`the file has ${lines.length} lines after a memo was typed`);
  }
  /* its background can be none, and is a colour again */
  await field(page, 'Background').locator('[data-sw="none"]').click();
  await shows('the background of the memo that has none', async () => (await back()).fill, NONE);
  await field(page, 'Background').locator('[data-sw="green"]').click();
  await shows(
    'the background of the memo that is green',
    async () => (await back()).fill,
    fill => fill !== NONE,
  );
  await undo('Change memo');
  await undo('Change memo');
  await undo('Add memo');
  await holds('the memo is undone', 1);
  await redo('Add memo');
  await redo('Change memo');
  await redo('Change memo');
  await holds('the memo is done again', 2);
  /* narrower, by the handle at the middle of its right side, it is as high as its text needs then */
  await click(310, 50);
  await selected('the memo is clicked', 1);
  const handle = await tool.locator('#sc-frame [data-handle="e"]').boundingBox();
  if (!handle) {
    fail('the memo that is selected has no handle at its right side');
  }
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2 - 20, handle.y + handle.height / 2, { steps: 4 });
  await page.mouse.move(handle.x + handle.width / 2 - 40, handle.y + handle.height / 2, { steps: 4 });
  await page.mouse.up();
  const narrow = await shows(
    'the box of the memo that is narrower',
    back,
    now => now.width === 120 && now.height > held,
  );
  const narrowed = await textOf(memo);
  if (!near(narrowed.box[3] - narrowed.box[1], narrow.height, 0.11)) {
    fail(`the memo is ${narrow.height} high and its text ${narrowed.box[3] - narrowed.box[1]}`);
  }
  lines = await lineIs(
    'the memo is narrower',
    memo,
    new RegExp(
      `^  - \\{ id: ${memo}, type: text, order: 2, x: 300, y: 40, width: 120, height: ${String(narrow.height).replace('.', '\\.')}, form: memo, fill: green, `,
    ),
    lines,
  );
  await undo('Scale memo');
  await shows('the box of the memo once that is undone', back, now => now.width === 160 && now.height === held);
  await redo('Scale memo');
  /* a memo that is clicked and not drawn is as large as one is */
  await chooseWay(page, 'memo');
  await click(...CLICKED);
  await typed('once the surface is clicked with the memo');
  await page.keyboard.type('ok');
  await page.keyboard.press('Escape');
  await holds('a memo is clicked and typed', 3);
  await settled('a memo is clicked and typed');
  const small = (await idsOf()).find(id => id !== label && id !== memo);
  lines = await lineIs(
    'a memo is clicked',
    small,
    `  - { id: ${small}, type: text, order: 3, x: 40, y: 230, width: 200, height: 120, form: memo, fill: yellow, text: "ok" }`,
    lines,
  );
  /* its background is under all of its box, though what it says is one line of it */
  await shows(
    'how high the background of a memo is that says one line',
    () => tool.locator(`#sc-plane [data-el="${small}"] .sc-text`).evaluate(words => words.offsetHeight),
    high => near(high, 120, 1),
  );

  /* ---- a shape carries a text of its own, typed after a double click, which goes where it goes (FR-035) ---- */
  await panel(page, 'toolbox');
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
  await holds('a shape is dropped', 4);
  await page.locator('#tx-q').fill('');
  const shape = (await idsOf()).find(id => ![label, memo, small].includes(id));
  const shapeBox = async () => {
    const [view, room] = [await viewOf(page), await roomOf(page)];
    const [rect] = await allOf(page, `#doc .tool #sc-plane [data-el="${shape}"] > :first-child`, list =>
      list.map(first => {
        const box = first.getBoundingClientRect();
        return { x: box.left, y: box.top, width: box.width, height: box.height };
      }),
    );
    return [
      (rect.x - room.x - view.x) / view.k,
      (rect.y - room.y - view.y) / view.k,
      rect.width / view.k,
      rect.height / view.k,
    ];
  };
  await page.mouse.dblclick(...(await at(...SHAPE)));
  await typed('after a double click on the shape');
  await focused('after a double click on the shape');
  await page.keyboard.type('Meter');
  await page.keyboard.press('Escape');
  await left('after Escape');
  const within = await written('of the shape', shape, { type: 'shape', says: 'Meter', typed: false, align: 'center' });
  /* it lies about the middle of the shape */
  const middle = box => [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
  const about = async () => {
    const [x, y, width, height] = await shapeBox();
    return [x + width / 2, y + height / 2];
  };
  const centred = async what => {
    const [is, expected] = [middle((await textOf(shape)).box), await about()];
    if (!near(is[0], expected[0], 1.5) || !near(is[1], expected[1], 1.5)) {
      fail(`the text of the shape ${what} has its middle at ${is} and the shape at ${expected}`);
    }
  };
  if (!within) {
    fail('the shape shows no text');
  }
  await centred('that was typed');
  lines = await lineIs(
    'a shape is typed into',
    shape,
    new RegExp(`^  - \\{ id: ${shape}, type: shape, .*, text: "Meter" \\}$`),
    lines,
  );
  await selected('a shape was typed into', 1);
  await shows('what a shape that says something has of a look', rows, [
    'Stroke type',
    'Size',
    'Colour',
    'Colour value',
    'Fill',
    'Fill value',
    ...WRITTEN.slice(0, 5),
    'Text colour',
    'Text colour value',
  ]);
  await field(page, 'Text colour').locator('[data-sw="blue"]').click();
  const blue = await shade('Text colour', 'blue');
  await written('of the shape in blue', shape, { colour: blue });
  await field(page, 'Weight').selectOption('bold');
  await written('of the shape in bold', shape, { weight: '700' });
  lines = await lineIs(
    'the text of a shape is written otherwise',
    shape,
    new RegExp(`^  - \\{ id: ${shape}, type: shape, .*, text: "Meter", weight: bold, textColour: blue \\}$`),
    lines,
  );
  /* the shape is moved: what it says goes with it */
  const was = middle((await textOf(shape)).box);
  await pull([SHAPE, [SHAPE[0] + 30, SHAPE[1] - 20]]);
  await shows(
    'where the text of the shape is once the shape is moved',
    async () => middle((await textOf(shape)).box),
    now => near(now[0], was[0] + 30, 1) && near(now[1], was[1] - 20, 1),
  );
  await centred('that was moved');
  await undo('Move shape');
  await shows(
    'where the text of the shape is once the move is undone',
    async () => middle((await textOf(shape)).box),
    now => near(now[0], was[0], 1) && near(now[1], was[1], 1),
  );
  /* left saying nothing, the shape stays and has no text, and nothing of how it was written */
  await click(...SHAPE);
  await page.keyboard.press('Enter');
  await typed('after Enter on the shape');
  await focused('after Enter on the shape');
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Escape');
  await left('after Escape');
  await holds('the text of a shape is taken out', 4);
  await shows(
    'whether the shape says something once its text is taken out',
    async () => !!(await textOf(shape)),
    false,
  );
  if (read) {
    /* by its keys: an id is 25 letters and digits at random, and one that held the letters "text" failed this */
    const bare = await shows(
      'the line of the shape without a text',
      async () => linesOf(await read()).find(line => idOf(line) === shape),
      line => !!line && !/, (text|weight|textColour): /.test(line),
      1000,
    );
    if (!bare) {
      fail('the shape has no line');
    }
  }
  await undo('Delete text of shape');
  await written('of the shape once that is undone', shape, { says: 'Meter', weight: '700', colour: blue });

  /* ---- and so does a connection line: its text lies at the middle of its route (FR-035) ---- */
  await chooseWay(page, 'line:straight');
  await pull(LOOSE);
  await holds('a line is drawn', 5);
  await settled('a line is drawn');
  const line = (await idsOf()).find(id => ![label, memo, small, shape].includes(id));
  await chooseWay(page, 'select');
  const half = [(LOOSE[0][0] + LOOSE[1][0]) / 2, (LOOSE[0][1] + LOOSE[1][1]) / 2];
  await page.mouse.dblclick(...(await at(...half)));
  await typed('after a double click on the line');
  await focused('after a double click on the line');
  await page.keyboard.type('feeds');
  await page.keyboard.press('Escape');
  await left('after Escape');
  await written('of the line', line, { type: 'line', says: 'feeds', typed: false });
  const onLine = async (what, expected) =>
    shows(
      `where the text of the line is ${what}, expected about ${expected}`,
      async () => middle((await textOf(line)).box),
      now => near(now[0], expected[0], 1.5) && near(now[1], expected[1], 1.5),
    );
  await onLine('that was typed', half);
  lines = await lineIs(
    'a line is typed into',
    line,
    new RegExp(`^  - \\{ id: ${line}, type: line, .*, text: "feeds" \\}$`),
    lines,
  );
  /* the line is moved with the keys: what it says goes with it */
  await page.locator('#sc-surface').focus();
  await page.keyboard.press('Shift+ArrowUp');
  await onLine('once the line is moved', [half[0], half[1] - 10]);
  await undo('Move line');
  await onLine('once the move is undone', half);
  await undo('Edit text of line');
  await shows('whether the line says something once its text is undone', async () => !!(await textOf(line)), false);
  await redo('Edit text of line');
  await written('of the line once it is done again', line, { says: 'feeds' });

  /* ---- an eraser takes no text (FR-025, FR-026) ---- */
  const beforeErasers = read ? await read() : '';
  for (const eraser of ['eraser', 'area-eraser']) {
    await chooseWay(page, eraser);
    const lies = (await textOf(label)).box;
    await pull([
      [lies[0] - 10, lies[1] + 10],
      [lies[2] + 10, lies[1] + 10],
      [350, 60],
      [100, 300],
    ]);
    await holds(`the ${eraser} was dragged over texts`, 5);
  }
  await written('after the erasers', label, { says: 'North\nhere and south!' });
  await written('of the memo after the erasers', memo, { says: SAYS });
  if (read && (await read()) !== beforeErasers) {
    fail('the file changed when an eraser was dragged over texts');
  }
  await chooseWay(page, 'select');

  /* ---- the page asked no other site for anything, and no object was drawn twice at a moment (FR-033) ---- */
  page.off('request', asks);
  const origin = new URL(page.url()).origin;
  const others = asked.filter(url => !url.startsWith(`${origin}/`) && !/^(data|blob):/.test(url));
  if (others.length) {
    fail(`the page asked another site for ${others[0]}`);
  }
  await once('texts');
  return { label, memo, small, shape, line };
}
