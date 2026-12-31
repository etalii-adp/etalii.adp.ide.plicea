/* Writing with the signs of a document: a name is spelled by its sounds, as the rules allow, and the signs of a new
   sentence are laid out in lines, the low ones over each other, as they stand on a wall. */
import type { Piece, Sign, Text, ToolDocument } from '../document';
import { plain, ruleOn } from './read';

export interface Token {
  /** The mark in the picture, or a name of its own for a sign of a sentence that is written. */
  readonly mark: string;
  readonly sign: string | undefined;
  readonly piece?: string;
  /** The name it spells, where it is of a name that is spelled out. */
  readonly name?: string;
}
export interface Spelled {
  readonly signs: readonly string[];
  /** The sounds that no sign says. */
  readonly missing: readonly string[];
}
const VOWEL = /[aeiou]/;
/** A name by its sounds, with the longest sign that fits each time. */
export function spell(doc: ToolDocument, name: string): Spelled {
  const says = (sign: Sign): string => plain((ruleOn(doc, 'loan') ? sign.also : undefined) ?? sign.says ?? '');
  const sounds = doc.signs
    .filter(one => one.kind === 'sound' && says(one))
    .sort((one, other) => says(other).length - says(one).length);
  const fill = ruleOn(doc, 'fill');
  const swaps = doc.rules.filter(one => one.is === 'swap' && !one.off && one.from && one.to);
  let left = plain(name).replace(/[^\p{L}]/gu, '');
  for (const swap of swaps) {
    left = left.replaceAll(plain(swap.from ?? ''), plain(swap.to ?? ''));
  }
  /* two of the same letter are one sound */
  left = left.replace(/(\p{L})\1+/gu, '$1');
  const [signs, missing]: [string[], string[]] = [[], []];
  while (left) {
    const fits = sounds.find(one => left.startsWith(says(one)));
    if (fits) {
      signs.push(fits.id);
      left = left.slice(says(fits).length);
      continue;
    }
    const [letter = ''] = left;
    const vowel = VOWEL.exec(left.slice(1))?.[0];
    const filled = fill && !VOWEL.test(letter) ? sounds.find(one => says(one) === letter + (vowel ?? '')) : undefined;
    if (filled) {
      signs.push(filled.id);
    } else if (!fill || vowel !== undefined || VOWEL.test(letter)) {
      missing.push(letter);
    }
    left = left.slice(1);
  }
  return { signs, missing };
}
const ofPiece = (doc: ToolDocument, piece: Piece): Token[] => {
  const ids = piece.word
    ? (doc.words.find(one => one.id === piece.word)?.signs ?? [])
    : piece.name
      ? spell(doc, piece.name).signs
      : piece.sign
        ? [piece.sign]
        : [];
  return ids.map((sign, at) => ({
    mark: `${piece.id}:${at}`,
    sign,
    piece: piece.id,
    ...(piece.name && !piece.word ? { name: piece.name } : {}),
  }));
};
/** The signs of a text, in the order they are read. Between the words of a new sentence stands the divider, if any. */
export function signsOf(doc: ToolDocument, text: Text): Token[] {
  if (!text.pieces) {
    return (text.marks ?? []).map(one => ({ mark: one.id, sign: one.sign }));
  }
  const divider = ruleOn(doc, 'divider') ? doc.signs.find(one => one.kind === 'divider') : undefined;
  return text.pieces.flatMap((piece, at) => [
    ...(divider && at > 0 && !piece.sign ? [{ mark: `${piece.id}:between`, sign: divider.id }] : []),
    ...ofPiece(doc, piece),
  ]);
}

export interface Laid {
  readonly mark: string;
  readonly sign: Sign;
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly high: number;
}
const LINE = 200;
const SPACE = 16;
/** The signs of a sentence in one line of 200 high: low signs share a column while they fit over each other. */
export function laid(doc: ToolDocument, tokens: readonly Token[]): { signs: Laid[]; wide: number; high: number } {
  const own = tokens.flatMap(token => {
    const sign = doc.signs.find(one => one.id === token.sign);
    return sign?.shape && sign.size ? [{ token, sign, size: sign.size }] : [];
  });
  const columns: (typeof own)[] = [];
  let high = 0;
  for (const one of own) {
    const last = columns[columns.length - 1];
    const next = one.size[1] + SPACE;
    if (last && high + next <= LINE + SPACE && one.size[1] < LINE * 0.6 && last.every(it => it.size[1] < LINE * 0.6)) {
      last.push(one);
      high += next;
    } else {
      columns.push([one]);
      high = next;
    }
  }
  let x = 0;
  const signs = columns.flatMap(column => {
    const wide = Math.max(...column.map(one => one.size[0]));
    const tall = column.reduce((sum, one) => sum + one.size[1], 0);
    const space = column.length > 1 ? Math.min(40, (LINE - tall) / (column.length - 1)) : 0;
    let y = Math.max(0, (LINE - tall - space * (column.length - 1)) / 2);
    const out = column.map(({ token, sign, size }) => {
      const place = { mark: token.mark, sign, x: x + (wide - size[0]) / 2, y, wide: size[0], high: size[1] };
      y += size[1] + space;
      return place;
    });
    x += wide + SPACE * 1.6;
    return out;
  });
  return { signs, wide: Math.max(1, x - SPACE * 1.6), high: LINE };
}
