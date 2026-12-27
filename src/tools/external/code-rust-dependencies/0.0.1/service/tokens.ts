/* The words, texts, numbers and marks of a Rust file, without its comments, as the reference of Rust has them
   (https://doc.rust-lang.org/reference/tokens.html). */
import { nth } from '../../../../../core/platform/present';

export interface Token {
  readonly is: 'word' | 'text' | 'number' | 'life' | 'mark';
  /* as it is written; of a text what it says */
  readonly text: string;
  readonly line: number;
  readonly start: number;
  readonly end: number;
}

const MARKS = '..= ... :: -> => == != <= >= && || += -= *= /= %= ^= &= |= ..'.split(' ');
const SPACE = /\s+|\/\/[^\n]*/y;
const RAW = /[bc]?r(#*)"/y;
const TEXT = /[bc]?"((?:[^"\\]|\\[\s\S])*)"/y;
const LETTER = /b?'([^'\\]|\\(?:x[0-9a-f]{2}|u\{[^}]*\}|[^xu]))'/iy;
const LIFE = /'[\p{L}_][\p{L}\p{N}_]*/uy;
const WORD = /(?:r#)?[\p{L}_][\p{L}\p{N}_]*/uy;
const NUMBER = /\d\w*(?:\.\d\w*)?(?:(?<=e)[+-]\d+)?/iy;
const PLACE = /\d+/y;

const ESCAPED: Readonly<Record<string, string>> = { n: '\n', r: '\r', t: '\t', 0: '\0' };
const plain = (text: string): string =>
  text.replace(/\\(?:\r?\n\s*|([^\r\n]))/g, (_, one: string | undefined) => (one ? (ESCAPED[one] ?? one) : ''));
/* where a comment ends, which may hold others */
function commentEnd(text: string, from: number): number {
  let deep = 0;
  for (let at = from; at < text.length; at++) {
    if (text.startsWith('/*', at)) {
      deep += 1;
      at += 1;
    } else if (text.startsWith('*/', at)) {
      deep -= 1;
      at += 1;
      if (!deep) {
        return at + 1;
      }
    }
  }
  return text.length;
}

/** The tokens of a file. */
export function tokensOf(text: string): Token[] {
  const found: Token[] = [];
  let line = 1;
  let at = 0;
  const on = (one: RegExp): RegExpExecArray | null => {
    one.lastIndex = at;
    return one.exec(text);
  };
  const pass = (end: number): void => {
    for (let next = text.indexOf('\n', at); next >= 0 && next < end; next = text.indexOf('\n', next + 1)) {
      line += 1;
    }
    at = end;
  };
  const add = (is: Token['is'], said: string, end: number): void => {
    found.push({ is, text: said, line, start: at, end });
    pass(end);
  };
  while (at < text.length) {
    const space = on(SPACE);
    if (space) {
      pass(at + space[0].length);
      continue;
    }
    if (text.startsWith('/*', at)) {
      pass(commentEnd(text, at));
      continue;
    }
    const raw = on(RAW);
    if (raw) {
      const close = text.indexOf(`"${raw[1]}`, at + raw[0].length);
      const end = close < 0 ? text.length : close;
      add('text', text.slice(at + raw[0].length, end), Math.min(end + 1 + nth(raw, 1).length, text.length));
      continue;
    }
    const said = on(TEXT) ?? on(LETTER);
    if (said) {
      add('text', plain(nth(said, 1)), at + said[0].length);
      continue;
    }
    const word = on(WORD);
    if (word) {
      add('word', word[0].replace(/^r#/, ''), at + word[0].length);
      continue;
    }
    const life = on(LIFE);
    if (life) {
      add('life', life[0], at + life[0].length);
      continue;
    }
    /* the second of pair.0.1 is no number with a fraction */
    const number = on(found.at(-1)?.text === '.' ? PLACE : NUMBER);
    if (number) {
      add('number', number[0], at + number[0].length);
      continue;
    }
    const mark = MARKS.find(one => text.startsWith(one, at)) ?? nth(text, at);
    add('mark', mark, at + mark.length);
  }
  return found;
}
