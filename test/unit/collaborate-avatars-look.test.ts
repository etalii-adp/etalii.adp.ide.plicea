/* The avatars as they are drawn (spec 102, FR-037): every colour of an avatar is a token both themes give a value of
   their own, each stands out from the surface of a drawing as a line of it must, so that a pointer and a frame are
   seen in either theme, and every figure has a drawing. */
import { leading, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { avatarColour } from '../../src/core/client/common/tool/presence';
import { FIGURE_ICONS } from '../../src/core/client/common/tool/figures';
import { AVATAR_COLOURS, FIGURES } from '../../src/core/storage/collaborate/avatars';

const css = readFileSync('src/core/client/common/css/tokens.css', 'utf8');
function tokensOf(selector: string): Map<string, string> {
  const from = css.indexOf(selector + ' {');
  assert.notEqual(from, -1);
  const rule = css.slice(from, css.indexOf('\n}', from));
  return new Map(
    [...rule.matchAll(/^\s*--([a-z-]+):\s*([^;]+);/gm)].map(([, name = '', value = '']) => [name, value.trim()]),
  );
}
const dark = tokensOf(':root');
const own = tokensOf(":root[data-theme='light']");
const light = new Map([...dark, ...own]);
function lightness(given: string): number {
  const value = /^#[0-9a-f]{3}$/i.test(given) ? given.replaceAll(/[0-9a-f]/gi, '$&$&') : given;
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value);
  assert.ok(hex, `${value} is not a colour of six digits`);
  const [r, g, b] = leading(
    hex
      .slice(1)
      .map(part => Number.parseInt(part, 16) / 255)
      .map(part => (part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)),
    3,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const apart = (a: string, b: string): number => {
  const [more, less] = leading(
    [lightness(a), lightness(b)].sort((x, y) => y - x),
    2,
  );
  return (more + 0.05) / (less + 0.05);
};

test('every colour of an avatar is a token of its own in both themes, and stands out from the surface', () => {
  assert.ok((AVATAR_COLOURS.length as number) >= 12);
  for (const colour of AVATAR_COLOURS) {
    assert.equal(avatarColour(colour), `var(--${colour})`);
    assert.ok(own.has(colour), `the light theme takes --${colour} from the dark one`);
    for (const [theme, has] of [
      ['dark', dark],
      ['light', light],
    ] as const) {
      const stands = apart(
        present(has.get(colour), 'has.get(colour)'),
        present(has.get('editor'), "has.get('editor')"),
      );
      assert.ok(stands >= 3, `${colour} stands ${stands.toFixed(2)} from the ${theme} surface`);
    }
  }
  assert.equal(new Set(AVATAR_COLOURS.map(colour => dark.get(colour))).size, AVATAR_COLOURS.length);
});

test('every figure of an avatar has a drawing, and there are sixteen', () => {
  assert.ok((FIGURES.length as number) >= 16);
  for (const figure of FIGURES) {
    assert.ok(FIGURE_ICONS[figure], `${figure} has no drawing`);
  }
});
