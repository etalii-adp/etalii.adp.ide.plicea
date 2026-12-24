/* The drawings of the examples (spec 100, FR-037, SC-007, SC-008), as the online version shows them: each opens without an
   error and draws every object its file holds, and what is drawn in a colour of the palette is drawn in the colour
   the theme that shows has for it, which is never the colour of the surface. A stroke that is made in one theme is read
   in the other, because its file names its colour and holds no value of a theme. */
import { readFile } from 'node:fs/promises';
import { shownText } from './page.mjs';
import { chooseWay, drag, fail, field, linesOf, objectsOf, panel, roomOf, shows } from './scribbles-walk.mjs';

/* the three drawings: the example each is of, the level that holds it, its file and its name */
export const EXAMPLE_DRAWINGS = [
  ['atlas-platform', 'Documentation', 'documentation/platform-sketch.adp', 'Platform sketch'],
  ['atlas-platform', 'Ingestion', 'ingestion/smart-meter-data-flow.adp', 'Smart meter data flow'],
  ['smart-charging-strategy', 'Explore', 'explore/charging-day.adp', 'Charging day'],
];
/* the objects of an example drawing, as its file holds them */
export const heldBy = async (example, file) =>
  linesOf(await readFile(new URL(`../../examples/${example}/${file}`, import.meta.url), 'utf8'));

const PALETTE = ['ink', 'grey', 'red', 'orange', 'yellow', 'lime', 'green', 'teal', 'blue', 'purple', 'pink', 'brown'];
/* the token a colour of the palette is drawn with (src/tools/adp-users/knowledge-scribbles/0.0.1/client/objects.tsx) */
const TOKEN = { ink: 'fg', grey: 'muted' };
const keyOf = (line, key) => new RegExp(`[{,] ${key}: ([a-z]+)[,} ]`).exec(line)?.[1];
const typeOf = line => keyOf(line, 'type');

/* The theme is chosen where a person chooses it, in the menu of the title bar. */
export async function chooseTheme(page, theme) {
  await page.locator('#w-gear').click();
  await page.locator('body > .menu > .mi', { hasText: theme === 'dark' ? 'Dark' : 'Light' }).click();
  await page.waitForFunction(to => document.documentElement.dataset.theme === to, theme);
}

/* what the page draws now: the colour of the surface, the colour the theme has for every colour of the palette, and
   for every object the colours it is painted in */
const drawnNow = page =>
  page.locator('#doc #sc').evaluate(
    (sc, { palette, token }) => {
      const probe = document.createElement('i');
      sc.append(probe);
      const themed = {};
      for (const name of palette) {
        probe.style.color = `var(--${token[name] ?? name})`;
        themed[name] = getComputedStyle(probe).color;
      }
      probe.remove();
      const objects = {};
      for (const element of sc.querySelectorAll('#sc-plane [data-el]')) {
        const paints = new Set();
        for (const part of [element, ...element.querySelectorAll('*')]) {
          const style = getComputedStyle(part);
          for (const paint of [style.stroke, style.fill, style.color, style.backgroundColor]) {
            if (paint && paint !== 'none' && paint !== 'rgba(0, 0, 0, 0)') {
              paints.add(paint);
            }
          }
        }
        objects[element.dataset.el] = [...paints];
      }
      return { surface: getComputedStyle(sc).backgroundColor, themed, objects };
    },
    { palette: PALETTE, token: TOKEN },
  );

/* Every object of the lines is drawn, and each in the colours of the palette its line names, as the theme that shows
   has them; none of those is the colour of the surface. A drawing is drawn anew when the theme changes, so the page is
   asked until it shows what is expected. */
export async function drawnInTheme(page, lines, theme) {
  const wrong = now => {
    const colours = new Set(Object.values(now.themed));
    if (colours.size !== PALETTE.length) {
      return `two colours of the palette are the same in the ${theme} theme`;
    }
    if (colours.has(now.surface)) {
      return `a colour of the palette is the colour of the surface in the ${theme} theme`;
    }
    for (const line of lines) {
      const id = /^ {2}- \{ id: ([0-9a-z]+), /.exec(line)[1];
      const paints = now.objects[id];
      if (!paints) {
        return `the object ${id} is not drawn`;
      }
      /* a memo is filled with a tint of its colour, and a text says what it says in the colour its line names */
      const memo = keyOf(line, 'form') === 'memo';
      const named = [keyOf(line, 'colour') ?? 'ink', ...(memo ? [] : [keyOf(line, 'fill')])].filter(
        name => name && name !== 'none',
      );
      for (const name of named) {
        if (!paints.includes(now.themed[name])) {
          return `the ${typeOf(line)} ${id} names ${name}, which is ${now.themed[name]} in the ${theme} theme, and is painted in ${paints.join(', ')}`;
        }
      }
    }
    return '';
  };
  await shows(`what the drawing shows in the ${theme} theme`, async () => wrong(await drawnNow(page)), '');
  return drawnNow(page);
}

/* An example drawing that is open: no message, nothing waiting, and as many objects as its file holds, each drawn. */
export async function opensWhole(page, lines) {
  await page.locator('#doc #sc-surface').waitFor();
  await shows('how many objects the surface says it draws', () => objectsOf(page), lines.length);
  await shows(
    'how many objects are drawn',
    () => page.locator('#doc #sc-plane [data-el]').evaluateAll(list => new Set(list.map(one => one.dataset.el)).size),
    lines.length,
  );
  if ((await page.locator('.toast').count()) !== 0) {
    fail('an example drawing opens with a message');
  }
  if ((await page.locator('#doc #sc').getAttribute('data-waiting')) !== '0') {
    fail('an example drawing that was opened waits to be written');
  }
  /* every type of object is among what is drawn */
  const types = await page
    .locator('#doc #sc-plane [data-el]')
    .evaluateAll(list => [...new Set(list.map(one => one.dataset.type))].sort());
  const held = [...new Set(lines.map(typeOf))].sort();
  if (JSON.stringify(types) !== JSON.stringify(held)) {
    fail(`the drawing draws ${types.join(', ')} and its file holds ${held.join(', ')}`);
  }
}

/* The drawing that is open in both themes, and a stroke made in each read in the other. */
export async function themes(page, lines) {
  const seen = {};
  for (const theme of ['light', 'dark']) {
    await chooseTheme(page, theme);
    seen[theme] = await drawnInTheme(page, lines, theme);
  }
  if (seen.light.surface === seen.dark.surface) {
    fail('the surface has the same colour in both themes');
  }
  if (seen.light.themed.ink === seen.dark.themed.ink) {
    fail('ink is the same colour in both themes');
  }

  /* a red stroke made in the dark theme, and a blue one in the light theme */
  const room = await roomOf(page);
  const made = [];
  for (const [theme, colour, y] of [
    ['dark', 'red', 0.12],
    ['light', 'blue', 0.2],
  ]) {
    await chooseTheme(page, theme);
    await chooseWay(page, 'pen');
    await panel(page, 'properties');
    await field(page, 'Colour').locator(`.sw[data-sw="${colour}"]`).click();
    const before = await objectsOf(page);
    /* places of the surface, from its top left corner */
    const at = room.height * y;
    await drag(page, [
      [room.width * 0.82, at],
      [room.width * 0.88, at + 6],
      [room.width * 0.94, at],
    ]);
    await shows(`a stroke made in the ${theme} theme`, () => objectsOf(page), before + 1);
    made.push(colour);
  }
  await chooseWay(page, 'select');
  await page.locator('[data-dm="text"]').click();
  await page.locator('#doc .code', { hasText: 'kind: adp/knowledge-scribbles@0.0.1' }).waitFor();
  const now = linesOf(await shownText(page));
  await page.locator('[data-dm="diagram"]').click();
  await page.locator('#doc #sc-surface').waitFor();
  const added = now.filter(line => !lines.includes(line));
  if (added.length !== 2 || added.some((line, i) => keyOf(line, 'colour') !== made[i] || typeOf(line) !== 'stroke')) {
    fail(`the two strokes are kept as: ${added.join(' | ')}`);
  }
  if (/#[0-9a-f]{3,8}\b|rgb\(/i.test(added.join('\n'))) {
    fail('a stroke of the palette is kept with the value of a theme');
  }
  /* the stroke made in the dark theme shows in the light one, where the page is now, and the other way round */
  const light = await drawnInTheme(page, now, 'light');
  await chooseTheme(page, 'dark');
  const dark = await drawnInTheme(page, now, 'dark');
  for (const colour of made) {
    if (light.themed[colour] === light.surface || dark.themed[colour] === dark.surface) {
      fail(`${colour} is the colour of the surface in a theme`);
    }
  }
}
