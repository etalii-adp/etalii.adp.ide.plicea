/* What the tests of the languages hold their colors to: that the grammar loses nothing of a text, that it says only
   elements the tool names, that the sample of the settings panel shows every one of them, and which element a piece of a
   text is. */
import assert from 'node:assert/strict';
import { piecesOf } from '../../../../base/library-designers/0.0.1/client/public';
import type { LanguageLook } from '../client/public';

/** The elements of a text, as "text KEY", without the key's language and without what is of none. */
export const elementsIn = ({ look }: LanguageLook, text: string): string[] =>
  piecesOf(text, look.grammar)
    .filter(piece => piece.as && piece.text.trim())
    .map(piece => `${piece.text.trim()} ${piece.as.replace(/^(?:org\.rust\.|[A-Z]+[._])/, '')}`);

/** Holds that a language says all of itself: its sample has each of its elements, and nothing else. */
export function holdsToItself({ language, look }: LanguageLook): void {
  const pieces = piecesOf(language.sample, look.grammar);
  assert.equal(pieces.map(piece => piece.text).join(''), language.sample);
  const shown = new Set(pieces.map(piece => piece.as).filter(Boolean));
  const said = new Set(language.elements.map(([key]) => key));
  assert.deepEqual(
    [...shown].filter(key => !said.has(key)),
    [],
    'elements of the sample that the tool does not name',
  );
  assert.deepEqual(
    [...said].filter(key => !shown.has(key)),
    [],
    'elements the sample does not show',
  );
}
