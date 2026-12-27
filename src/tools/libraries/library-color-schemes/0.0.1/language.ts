/* What a language tool says of the colors of its texts, and what is made of it: how its texts look in the text editor
   (src/core/platform/client/language.ts, ToolLook). */
import type { TextGrammar, ToolLook } from '../../../../core/platform/client/language';
import { keptIn } from './kept';
import { DEFAULT_LABELS, type Fallbacks } from './defaults';
import { keysOf, TEXT } from './scheme';
import { styleOf } from './style';

/* an element of a language: its key in a color scheme, what the Settings call it, with the group it is of before //
   where it is of one, and the key it falls back to where that is not one every language has (defaults.ts) */
export type ColorElement = readonly [key: string, label: string, fallback?: string];

export interface LanguageColors {
  /* what the tool is called (ToolNamed) */
  readonly name: string;
  readonly elements: readonly ColorElement[];
  /* further keys that elements fall back to, each with what it falls back to and what it is called, as the ones of
     JavaScript for TypeScript */
  readonly between?: readonly ColorElement[];
  /* what its texts are made of: the elements it says are the keys */
  readonly grammar: TextGrammar;
  /* a text that shows its elements, in the settings panel */
  readonly sample: string;
}

/* the key the scheme of a language is kept by among the settings of its tool */
export const COLORS = 'colors';

export const fallbacksOf = ({ elements, between = [] }: LanguageColors): Fallbacks =>
  Object.fromEntries([...elements, ...between].flatMap(([key, , fallback]) => (fallback ? [[key, fallback]] : [])));
/** The keys a scheme can say something of for a language. */
export const keysFor = (language: LanguageColors): Set<string> =>
  keysOf(
    language.elements.map(([key]) => key),
    fallbacksOf(language),
  );
/** What a key a language falls back to is called. */
export const labelOf = (language: LanguageColors, key: string): string =>
  key === TEXT
    ? 'the default text'
    : (
        [...language.elements, ...(language.between ?? [])].find(([one]) => one === key)?.[1] ??
        `Language Defaults//${DEFAULT_LABELS[key] ?? key}`
      ).replace('//', ': ');

/** How the texts of a language look. */
export function lookFor(language: LanguageColors): ToolLook {
  const fallbacks = fallbacksOf(language);
  return {
    grammar: language.grammar,
    style: held =>
      styleOf(
        language.name,
        language.elements.map(([key]) => key),
        fallbacks,
        keptIn(held(COLORS)),
      ),
  };
}
