/* The colours of a drawing in both themes (src/core/client/portal/css/tokens.css): every colour of the palette is a token that
   each theme has a value for, and none of them is the colour of the surface in either, so what is drawn in one theme is
   read in the other. A colour that is not of the palette is drawn as its value. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PALETTE } from '../document';
import { colourOf } from '../client/objects/letters';
import { leading, nth, present } from '../../../../../core/platform/present';

/* the token the surface of a drawing has as its colour (.sc in src/tools/adp-users/knowledge-scribbles/0.0.1/client/tools.css) */
const SURFACE = 'editor';
/* how far a colour has to stand out from the surface: what a line of a drawing needs to be seen (WCAG 1.4.11) */
const LEAST = 3;

/* the tokens of a rule of the file, by their name */
function tokensOf(css: string, selector: string): Map<string, string> {
  const from = css.indexOf(selector + ' {');
  assert.notEqual(from, -1, `tokens.css has no rule for ${selector}`);
  const rule = css.slice(from, css.indexOf('\n}', from));
  const tokens = new Map<string, string>();
  for (const found of rule.matchAll(/^\s*--([a-z-]+):\s*([^;]+);/gm)) {
    const [, name, value] = leading(found, 3);
    tokens.set(name, value.trim());
  }
  return tokens;
}
const css = readFileSync('src/core/client/portal/css/tokens.css', 'utf8');
const dark = tokensOf(css, ':root');
/* the light theme says only what differs from the dark one */
const light = new Map([...dark, ...tokensOf(css, ":root[data-theme='light']")]);
const THEMES = [
  ['dark', dark],
  ['light', light],
] as const;

/* a colour of six digits, or of three, as its three parts between 0 and 1 */
function parts(value: string): [number, number, number] {
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(value);
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(
    short
      ? `#${short
          .slice(1)
          .map(c => c + c)
          .join('')}`
      : value,
  );
  assert.ok(long, `${value} is not a colour of three or six digits`);
  return [nth(long, 1), nth(long, 2), nth(long, 3)].map(part => Number.parseInt(part, 16) / 255) as [
    number,
    number,
    number,
  ];
}
/* how light a colour is, and how far two colours stand apart, as WCAG counts them */
function lightness(value: string): number {
  const [r, g, b] = leading(
    parts(value).map(part => (part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)),
    3,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function apart(a: string, b: string): number {
  const [more, less] = leading(
    [lightness(a), lightness(b)].sort((x, y) => y - x),
    2,
  );
  return (more + 0.05) / (less + 0.05);
}
/* the token a colour of the palette is drawn in */
function tokenOf(colour: string): string {
  const token = /^var\(--([a-z-]+)\)$/.exec(colourOf(colour));
  assert.ok(token, `${colour} is drawn as ${colourOf(colour)}, which is not a token`);
  return nth(token, 1);
}

test('every colour of the palette is a token of its own that both themes have a value for', () => {
  const tokens = PALETTE.map(tokenOf);
  assert.equal(new Set(tokens).size, PALETTE.length, 'two colours of the palette are one token');
  for (const [theme, has] of THEMES) {
    for (const token of tokens) {
      assert.ok(has.has(token), `the ${theme} theme has no --${token}`);
    }
  }
  /* the light theme has its own value for each, and does not take the dark one */
  const own = tokensOf(css, ":root[data-theme='light']");
  for (const token of tokens) {
    assert.ok(own.has(token), `the light theme takes --${token} from the dark one`);
  }
});

test('no colour of the palette is the colour of the surface in either theme, and each stands out from it', () => {
  for (const [theme, has] of THEMES) {
    const surface = present(has.get(SURFACE), 'has.get(SURFACE)');
    for (const colour of PALETTE) {
      const value = present(has.get(tokenOf(colour)), 'has.get(tokenOf(colour))');
      assert.notDeepEqual(parts(value), parts(surface), `${colour} is the colour of the surface in the ${theme} theme`);
      const stands = apart(value, surface);
      assert.ok(stands >= LEAST, `${colour} (${value}) stands ${stands.toFixed(2)} from the ${theme} surface`);
    }
  }
});

test('the surface of a drawing has the colour the palette is held against', () => {
  const view = readFileSync('src/tools/adp-users/knowledge-scribbles/0.0.1/client/view.css', 'utf8');
  const rule = view.slice(view.indexOf('.sc {'), view.indexOf('}', view.indexOf('.sc {')));
  assert.match(rule, new RegExp(`background(-color)?: var\\(--${SURFACE}\\);`));
});

test('the surface is the lightest of the light theme and the darkest of the dark one, so ink is read on both', () => {
  assert.ok(lightness(present(dark.get(SURFACE), 'dark.get(SURFACE)')) < 0.05);
  assert.ok(lightness(present(light.get(SURFACE), 'light.get(SURFACE)')) > 0.9);
  assert.ok(apart(present(dark.get('fg'), "dark.get('fg')"), present(dark.get(SURFACE), 'dark.get(SURFACE)')) >= 7);
  assert.ok(apart(present(light.get('fg'), "light.get('fg')"), present(light.get(SURFACE), 'light.get(SURFACE)')) >= 7);
});

test('a colour that is none of the palette is drawn as its value, and no colour as ink', () => {
  assert.equal(colourOf('#ff00aa'), '#ff00aa');
  assert.equal(colourOf(undefined), colourOf('ink'));
  assert.equal(colourOf('ink'), 'var(--fg)');
  assert.equal(colourOf('grey'), 'var(--muted)');
  assert.equal(colourOf('lime'), 'var(--lime)');
});
