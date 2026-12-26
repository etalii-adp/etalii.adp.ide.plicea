/* The color schemes: what holds of an element is what IntelliJ IDEA shows of it, a scheme is read from an .icls file and
   written to one without a loss, what a person changes is kept, and what somebody else wrote does no harm. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bundled } from '../bundled';
import { groupsOf } from '../client/colors';
import { colorIn, readIcls, writeIcls } from '../icls';
import {
  keptIn,
  keptText,
  lineNamed,
  namesIn,
  ownNamed,
  toExport,
  withAttribute,
  withColor,
  withCopy,
  withImported,
  withName,
  without,
} from '../kept';
import { fallbacksOf, keysFor, labelOf, lookFor, type LanguageColors } from '../language';
import { editorColor, fallbackOf, INHERITS, isDark, resolve } from '../scheme';

const LANGUAGE: LanguageColors = {
  name: 'someLang',
  elements: [
    ['PY.KEYWORD', 'Keyword', 'DEFAULT_KEYWORD'],
    ['PY.LINE_COMMENT', 'Comments//Line comment', 'DEFAULT_LINE_COMMENT'],
    ['PY.SELF_PARAMETER', 'self', 'DEFAULT_PARAMETER'],
    ['PY.DOT', 'Dot', 'DEFAULT_DOT'],
  ],
  grammar: { start: { rules: [] } },
  sample: '',
};
const fallbacks = fallbacksOf(LANGUAGE);
const NONE = keptIn('');
const lookIn = (kept: typeof NONE, name: string, key: string) => resolve(lineNamed(kept, name), key, fallbacks);

test('an element looks as in IntelliJ IDEA: by its own key, by those of the schemes below, or by what it falls back to', () => {
  assert.deepEqual(lookIn(NONE, 'Light', 'PY.KEYWORD'), { look: { fg: '0033b3' }, from: 'DEFAULT_KEYWORD' });
  assert.deepEqual(lookIn(NONE, 'Islands Dark', 'PY.KEYWORD').look, { fg: 'cf8e6d' });
  assert.deepEqual(lookIn(NONE, 'Light', 'PY.LINE_COMMENT').look, { fg: '8c8c8c', italic: true });
  assert.deepEqual(lookIn(NONE, 'Islands Dark', 'PY.LINE_COMMENT').look, { fg: '7a7e85' });
  /* what the Python support says of Default holds in every scheme that builds on it */
  assert.deepEqual(lookIn(NONE, 'Light', 'PY.SELF_PARAMETER'), { look: { fg: '94558d' } });
  /* what is said of nowhere is the default text */
  assert.deepEqual(lookIn(NONE, 'Light', 'DEFAULT_PARAMETER').look, { fg: '000000' });
  assert.equal(isDark(lineNamed(NONE, 'Light')), false);
  assert.equal(isDark(lineNamed(NONE, 'Default')), false);
  assert.equal(isDark(lineNamed(NONE, 'Islands Dark')), true);
  assert.equal(editorColor(lineNamed(NONE, 'Light'), 'CARET_COLOR'), '000000');
});

test('a color is read as a file writes it, without its first zeros', () => {
  assert.equal(colorIn('0'), '000000');
  assert.equal(colorIn('33B3'), '0033b3');
  assert.equal(colorIn('ffffff3b'), 'ffffff3b');
  assert.equal(colorIn('#a6d2ff'), 'a6d2ff');
  assert.equal(colorIn(''), undefined);
  assert.equal(colorIn('red;}'), undefined);
});

test('what a scheme holds is the same after it went through an .icls file', () => {
  let kept = withCopy(NONE, 'Islands Dark').kept;
  const name = 'Islands Dark copy';
  kept = withAttribute(kept, name, 'PY.KEYWORD', {
    fg: '010203',
    bg: '000005',
    bold: true,
    italic: true,
    effect: 'underwaved',
    effectColor: '0000ff',
  });
  kept = withAttribute(kept, name, 'PY.SELF_PARAMETER', INHERITS);
  kept = withAttribute(kept, name, 'PY.DOT', {});
  kept = withColor(kept, name, 'CARET_COLOR', 'abcdef');
  const text = writeIcls(toExport(kept, name), key => fallbackOf(key, fallbacks));
  assert.match(text, /^<scheme name="Islands Dark copy" version="142" parent_scheme="Darcula">/);
  assert.match(text, /<option name="PY\.SELF_PARAMETER" baseAttributes="DEFAULT_PARAMETER" \/>/);
  const read = readIcls(text, () => true);
  assert.ok(typeof read !== 'string', JSON.stringify(read));
  const made = withImported(NONE, read);
  assert.equal(made.name, name);
  /* it is a dark one, so the dark theme has it */
  assert.equal(made.kept.dark, name);
  assert.equal(made.kept.light, 'Light');
  for (const key of keysFor(LANGUAGE)) {
    assert.deepEqual(lookIn(made.kept, name, key), lookIn(kept, name, key), key);
  }
  assert.equal(editorColor(lineNamed(made.kept, name), 'CARET_COLOR'), 'abcdef');
  assert.equal(editorColor(lineNamed(made.kept, name), 'LINE_NUMBERS_COLOR'), '4b5059');
});

test('a file as IntelliJ IDEA writes it is read, and of it what the language has', () => {
  const read = readIcls(
    `<scheme name="_@user_Light" version="142" parent_scheme="Default">
      <metaInfo><property name="created">2026</property><property name="originalScheme">Light</property></metaInfo>
      <option name="FONT_SCALE" value="1.0" />
      <colors><option name="CARET_COLOR" value="ff" /><option name="ADDED_LINES_COLOR" value="1" /></colors>
      <attributes>
        <option name="DEFAULT_KEYWORD"><value><option name="FOREGROUND" value="80" /><option name="FONT_TYPE" value="1" /></value></option>
        <option name="PY.KEYWORD" baseAttributes="DEFAULT_KEYWORD" />
        <option name="PY.DOT"><value /></option>
        <option name="KOTLIN_LABEL"><value><option name="FOREGROUND" value="4a86e8" /></value></option>
      </attributes>
    </scheme>`,
    key => keysFor(LANGUAGE).has(key),
  );
  assert.deepEqual(read, {
    name: 'Light',
    parent: 'Default',
    colors: { CARET_COLOR: '0000ff' },
    attributes: { DEFAULT_KEYWORD: { fg: '000080', bold: true }, 'PY.KEYWORD': 'inherits', 'PY.DOT': {} },
  });
  assert.ok(typeof read !== 'string');
  /* one that has the name of another is given a name of its own */
  assert.equal(withImported(NONE, read).name, 'Light 2');
});

test('a file that is no color scheme says why', () => {
  assert.match(JSON.stringify(readIcls('<scheme name="a">', () => true)), /^"it is not well-formed at line 1/);
  assert.equal(
    readIcls('<project />', () => true),
    'it holds no color scheme.',
  );
  assert.equal(
    readIcls('<scheme />', () => true),
    'its color scheme has no name.',
  );
});

test('a scheme that comes with IntelliJ IDEA is changed under its own name, and is as it came once that is taken back', () => {
  const kept = withAttribute(NONE, 'Light', 'PY.KEYWORD', { fg: 'ff0000' });
  assert.deepEqual(lookIn(kept, 'Light', 'PY.KEYWORD').look, { fg: 'ff0000' });
  assert.deepEqual(lookIn(kept, 'Light', 'PY.LINE_COMMENT').look, { fg: '8c8c8c', italic: true });
  assert.deepEqual(namesIn(kept), namesIn(NONE));
  const text = keptText(kept);
  assert.deepEqual(keptIn(text), kept);
  assert.equal(toExport(kept, 'Light').name, 'Light changed');
  assert.deepEqual(toExport(kept, 'Light').attributes['PY.KEYWORD'], { fg: 'ff0000' });
  assert.equal(keptText(without(kept, 'Light')), undefined);
  assert.deepEqual(bundled('Light')?.attributes['PY.KEYWORD'], undefined);
});

test('a scheme that is renamed or deleted is so in the themes that have it', () => {
  const copy = withCopy(NONE, 'Default');
  assert.equal(copy.name, 'Classic Light copy');
  const renamed = withName({ ...copy.kept, light: copy.name }, copy.name, 'Mine');
  assert.equal(renamed.light, 'Mine');
  assert.ok(ownNamed(renamed, 'Mine'));
  assert.equal(without(renamed, 'Mine').light, 'Light');
});

test('what somebody else kept is read as colors or not at all, and never as a style', () => {
  const kept = keptIn(
    JSON.stringify({
      light: 'Evil',
      dark: 'gone',
      schemes: [
        {
          name: 'Evil',
          parent: 'Evil',
          colors: { CARET_COLOR: 'red;} body{display:none' },
          attributes: { 'PY.KEYWORD': { fg: '0;}*{color:red', bg: '123456', effect: 'url(x)' }, 'PY.DOT': 7 },
        },
        { name: 3 },
        null,
      ],
    }),
  );
  assert.equal(kept.dark, 'Islands Dark');
  assert.deepEqual(kept.schemes, [
    { name: 'Evil', parent: 'Default', colors: {}, attributes: { 'PY.KEYWORD': { bg: '123456' } } },
  ]);
  for (const text of ['{', '[]', '7', '""']) {
    assert.deepEqual(keptIn(text), NONE);
  }
});

test('the style sheet colors each element by its class, in both themes', () => {
  const style = lookFor(LANGUAGE).style(() => '');
  assert.match(style, /^\.look-someLang \.x-PY_KEYWORD\{color:#cf8e6d\}$/m);
  assert.match(style, /^:root\[data-theme='light'\] \.look-someLang \.x-PY_KEYWORD\{color:#0033b3\}$/m);
  /* what only one theme says is said of the other as well, so that nothing of one is left in the other */
  assert.match(style, /^\.look-someLang \.x-PY_LINE_COMMENT\{color:#7a7e85;font-style:inherit\}$/m);
  assert.match(style, /^\.code\.look-someLang\{color:#bcbec4;background:#191a1c;/m);
});

test('the elements are listed in their groups, and what one falls back to has a name', () => {
  assert.deepEqual(
    groupsOf(LANGUAGE).map(group => [group.title, group.elements.length]),
    [
      ['General', 4],
      ['Language', 3],
      ['Comments', 1],
    ],
  );
  assert.equal(labelOf(LANGUAGE, 'DEFAULT_LINE_COMMENT'), 'Language Defaults: Line comment');
  assert.equal(labelOf(LANGUAGE, 'TEXT'), 'the default text');
});
