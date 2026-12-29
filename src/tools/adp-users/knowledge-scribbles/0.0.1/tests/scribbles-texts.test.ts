/* A text as it is written (spec 100, FR-032 to FR-035, research R14): the element that holds it says its font by its
   name, its letters, its colour and, for a memo, its background; and the fonts are lists of fonts a person's system
   may have, of which none is a file of the concept and none is asked of another site. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ALIGNS, FONTS, WEIGHTS } from '../document';
import { memoBack } from '../client/objects';
import { WEIGHT_VALUES, writtenAs } from '../client/objects/letters';
import { nth } from '../../../../../core/platform/present';

const FOLDER = 'src/tools/adp-users/knowledge-scribbles/0.0.1/client';
const view = readFileSync(`${FOLDER}/view.css`, 'utf8');
/* the declarations of the rule with a selector, which the file has once */
function ruleOf(selector: string): string {
  const from = view.indexOf(`\n${selector} {`);
  assert.notEqual(from, -1, `view.css has no rule for ${selector}`);
  assert.equal(view.indexOf(`\n${selector} {`, from + 1), -1, `view.css has two rules for ${selector}`);
  return view.slice(view.indexOf('{', from) + 1, view.indexOf('\n}', from));
}
/* the families every browser has, of which a list of fonts ends in one */
const GENERIC = ['sans-serif', 'serif', 'monospace', 'cursive'];

test('a text that says nothing of its look is written in the sans font at 16, normal, upright, in ink', () => {
  assert.deepEqual(writtenAs({}, undefined, 'left'), {
    'data-font': 'sans',
    'data-align': 'left',
    style: 'font-size:16px;font-weight:400;font-style:normal;color:var(--fg)',
  });
  /* the text of a shape is in the middle unless it says otherwise */
  assert.equal(writtenAs({}, undefined, 'centre')['data-align'], 'centre');
  assert.equal(writtenAs({ align: 'right' }, undefined, 'centre')['data-align'], 'right');
});

test('a text is written with its font, size, weight, slant, alignment and colour, of the palette or a value', () => {
  assert.deepEqual(
    writtenAs({ font: 'hand', textSize: 24, weight: 'bold', italic: true, align: 'right' }, 'red', 'left'),
    {
      'data-font': 'hand',
      'data-align': 'right',
      style: 'font-size:24px;font-weight:700;font-style:italic;color:var(--red)',
    },
  );
  assert.match(writtenAs({ textSize: 12.5 }, '#12ab34', 'left').style, /^font-size:12\.5px;.*;color:#12ab34$/);
});

test('every weight has its letters, heavier from light to bold, with normal and bold as a browser knows them', () => {
  assert.deepEqual(Object.keys(WEIGHT_VALUES), [...WEIGHTS]);
  const values = WEIGHTS.map(weight => WEIGHT_VALUES[weight]);
  assert.deepEqual(
    values,
    [...values].sort((a, b) => a - b),
  );
  assert.equal(new Set(values).size, WEIGHTS.length);
  assert.equal(WEIGHT_VALUES.normal, 400);
  assert.equal(WEIGHT_VALUES.bold, 700);
  for (const weight of WEIGHTS) {
    assert.match(writtenAs({ weight }, undefined, 'left').style, /font-weight:[3-7]00;/);
  }
});

test('the background of a memo is a tint of a colour of the palette, a value as it is, and nothing for none, which a memo that says no background has', () => {
  assert.equal(memoBack(undefined), undefined);
  assert.equal(memoBack('yellow'), 'color-mix(in srgb, var(--yellow) 30%, var(--editor))');
  assert.equal(memoBack('green'), 'color-mix(in srgb, var(--green) 30%, var(--editor))');
  assert.equal(memoBack('#12ab34'), '#12ab34');
  assert.equal(memoBack('none'), undefined);
  /* and it is what the element that holds what the memo says has as its background, or does not have */
  assert.match(
    writtenAs({}, undefined, 'left', memoBack('green')).style,
    /;background:color-mix\(in srgb, var\(--green\) 30%, var\(--editor\)\)$/,
  );
  assert.ok(!writtenAs({}, undefined, 'left', memoBack('none')).style.includes('background'));
});

test('every font is a list of fonts that ends in a family every browser has, and every alignment has its rule', () => {
  for (const font of FONTS) {
    const [, list] = /font-family:\s*([^;]+);/.exec(ruleOf(`.sc-text[data-font='${font}']`)) ?? [];
    assert.ok(list, `the rule of the font ${font} names no fonts`);
    const fonts = list.split(',').map(name => name.trim());
    assert.ok(fonts.length >= 3, `the font ${font} is a list of ${fonts.length}`);
    assert.ok(GENERIC.includes(nth(fonts, fonts.length - 1)), `the fonts of ${font} end in ${fonts[fonts.length - 1]}`);
  }
  /* the hand font ends in the family of written letters, and the mono font in the one whose letters are as wide */
  assert.match(ruleOf(".sc-text[data-font='hand']"), /cursive;$/);
  assert.match(ruleOf(".sc-text[data-font='mono']"), /monospace;$/);
  assert.match(ruleOf(".sc-text[data-font='serif']"), / serif;$/);
  /* left is how a text is written unless a rule says otherwise */
  assert.match(ruleOf('.sc-text'), /text-align: left;/);
  for (const align of ALIGNS.filter(align => align !== 'left')) {
    assert.match(ruleOf(`.sc-text[data-align='${align}']`), /text-align: (center|right);/);
  }
  /* no other rule of the file names a font: what is measured is written with the same list as what is drawn */
  assert.equal(view.match(/font-family:/g)?.length, FONTS.length);
});

test('a line of a text is as high for every font, and a memo wraps where a label does not', () => {
  assert.match(ruleOf('.sc-text'), /line-height: 1\.25;/);
  assert.match(ruleOf('.sc-text'), /white-space: pre;/);
  assert.match(ruleOf('.sc-text.wraps'), /white-space: pre-wrap;/);
  assert.match(ruleOf('.sc-text.wraps'), /overflow-wrap: anywhere;/);
  /* the background of a memo is under all of its box, and under more when it says more than the box holds */
  assert.match(ruleOf('.sc-words > .sc-text.wraps'), /min-height: 100%;/);
});

test('no file of the tool brings a font or asks another site for one (FR-033)', () => {
  const files = readdirSync(FOLDER);
  assert.deepEqual(
    files.filter(file => /\.(woff2?|ttf|otf|eot)$/i.test(file)),
    [],
  );
  for (const file of files.filter(file => /\.(css|ts|tsx)$/.test(file))) {
    const text = readFileSync(`${FOLDER}/${file}`, 'utf8');
    assert.ok(!/@font-face|@import\b/.test(text), `${file} brings a font or another style sheet`);
    assert.ok(!/url\(\s*['"]?(https?:)?\/\//.test(text), `${file} asks another site for something`);
    assert.ok(!/fonts\.(googleapis|gstatic)|use\.typekit|new FontFace\(/.test(text), `${file} loads a font`);
  }
  assert.ok(!view.includes('url('), 'the styles of the tool name a file');
});
