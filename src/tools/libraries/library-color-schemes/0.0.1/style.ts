/* What the look of a key is in CSS, and the style sheet of a language: the colors of the texts of it in the light theme
   and in the dark one, each by the scheme that theme has. */
import { elementClass, lookClass } from '../../../../core/platform/client/language';
import type { Theme } from './bundled';
import { lineNamed, type Kept } from './kept';
import type { Fallbacks } from './defaults';
import { editorColor, resolve, TEXT, type Look, type Scheme } from './scheme';

const hash = (color: string): string => `#${color}`;
const LINES = {
  boxed: '',
  underscored: 'underline solid',
  underwaved: 'underline wavy',
  strikeout: 'line-through solid',
  bold: 'underline solid 2px',
  dotted: 'underline dotted 2px',
} as const;

/** What a look is in CSS, each property it says something of. */
export function cssOf({ fg, bg, bold, italic, effect, effectColor }: Look): Record<string, string> {
  return {
    ...(fg ? { color: hash(fg) } : {}),
    ...(bg ? { background: hash(bg) } : {}),
    ...(bold ? { 'font-weight': '700' } : {}),
    ...(italic ? { 'font-style': 'italic' } : {}),
    ...(effect && effectColor
      ? effect === 'boxed'
        ? { 'box-shadow': `inset 0 0 0 1px ${hash(effectColor)}` }
        : { 'text-decoration': `${LINES[effect]} ${hash(effectColor)}` }
      : {}),
  };
}
/** What a scheme says of the text as a whole, in CSS: its background and letters, and the colors the text editor takes
    for its line numbers, its caret and what is selected. */
export function editorCss(line: readonly Scheme[]): Record<string, string> {
  const { fg = '000000', bg = 'ffffff' } = resolve(line, TEXT, {}).look;
  return {
    color: hash(fg),
    background: hash(bg),
    '--editor': hash(bg),
    '--dim': hash(editorColor(line, 'LINE_NUMBERS_COLOR') ?? fg),
    '--caret': hash(editorColor(line, 'CARET_COLOR') ?? fg),
    '--sel-text': hash(editorColor(line, 'SELECTION_BACKGROUND') ?? 'a6d2ff'),
  };
}

const written = (css: Readonly<Record<string, string>>): string =>
  Object.entries(css)
    .map(([property, value]) => `${property}:${value}`)
    .join(';');
/* what a property is where a look says nothing of it, said where the other theme says something */
const UNSAID: Readonly<Record<string, string>> = {
  color: 'inherit',
  background: 'none',
  'font-weight': 'inherit',
  'font-style': 'inherit',
  'text-decoration': 'none',
  'box-shadow': 'none',
};

/** The style sheet of the texts of a language, by the name of its tool and the keys its grammar says. */
export function styleOf(name: string, keys: Iterable<string>, fallbacks: Fallbacks, kept: Kept): string {
  const themes = { light: lineNamed(kept, kept.light), dark: lineNamed(kept, kept.dark) };
  const looks = [...keys].flatMap(key => {
    const both = {
      light: cssOf(resolve(themes.light, key, fallbacks).look),
      dark: cssOf(resolve(themes.dark, key, fallbacks).look),
    };
    const said = Object.keys(UNSAID).filter(property => both.light[property] ?? both.dark[property]);
    return said.length ? [{ key, both, said }] : [];
  });
  const text = lookClass(name);
  /* the rules of a theme, each after what says that the page has it */
  const rules = (theme: Theme, on: string): string =>
    [
      `${on}.code.${text}{${written(editorCss(themes[theme]))}}`,
      ...looks.map(({ key, both, said }) => {
        const css = Object.fromEntries(
          said.map(property => [property, both[theme][property] ?? UNSAID[property] ?? '']),
        );
        return `${on}.${text} .${elementClass(key)}{${written(css)}}`;
      }),
    ].join('\n');
  /* the themes as the page has them (src/core/client/common/css/tokens.css): dark, unless it says light, or says nothing
     on a computer that is light */
  return [
    rules('dark', ''),
    rules('light', ":root[data-theme='light'] "),
    `@media (prefers-color-scheme: light){\n${rules('light', ":root:not([data-theme='dark']) ")}\n}`,
  ].join('\n');
}
