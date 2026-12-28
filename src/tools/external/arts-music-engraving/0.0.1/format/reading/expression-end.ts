/* Where a music expression of LilyPond ends in the text. */
import { present } from '../../../../../../core/platform/present';

/* where a music expression that starts at an offset ends: \new and \context with their \with, braces, << >>, \relative,
   \fixed and \transpose with their pitches, a variable; strings and comments are passed over */
export function expressionEnd(text: string, at: number): number {
  const skip = (from: number): number => {
    let index = from;
    for (;;) {
      while (index < text.length && /\s/.test(present(text[index], 'text[index]'))) {
        index++;
      }
      if (text.startsWith('%{', index)) {
        const end = text.indexOf('%}', index + 2);
        index = end < 0 ? text.length : end + 2;
      } else if (text[index] === '%') {
        const end = text.indexOf('\n', index);
        index = end < 0 ? text.length : end + 1;
      } else {
        return index;
      }
    }
  };
  const word = (from: number): number => {
    let index = from;
    while (
      index < text.length &&
      /[\\A-Za-z0-9_.,'!?=-]/.test(present(text[index], 'text[index]')) &&
      !text.startsWith('<<', index)
    ) {
      if (index > from && text[index] === '\\') {
        break;
      }
      index++;
    }
    return index;
  };
  /* to the closing of what opens at from, by the depth of its own kind of bracket */
  const closing = (from: number, open: string, close: string): number => {
    let depth = 0;
    let index = from;
    while (index < text.length) {
      if (text[index] === '"') {
        index++;
        while (index < text.length && text[index] !== '"') {
          index += text[index] === '\\' ? 2 : 1;
        }
        index++;
        continue;
      }
      if (text[index] === '%') {
        index = skip(index);
        continue;
      }
      if (text.startsWith(open, index)) {
        depth++;
        index += open.length;
        continue;
      }
      if (text.startsWith(close, index)) {
        depth--;
        index += close.length;
        if (depth === 0) {
          return index;
        }
        continue;
      }
      index++;
    }
    return text.length;
  };
  const start = skip(at);
  if (text[start] === '{') {
    return closing(start, '{', '}');
  }
  if (text.startsWith('<<', start)) {
    return closing(start, '<<', '>>');
  }
  const command = /^\\[A-Za-z]+/.exec(text.slice(start))?.[0];
  if (command === '\\new' || command === '\\context') {
    let index = skip(start + command.length);
    index = word(index);
    const named = /^\s*=\s*(?:"(?:[^"\\]|\\.)*"|[A-Za-z]+)/.exec(text.slice(index));
    if (named) {
      index += named[0].length;
    }
    const withBlock = /^\s*\\with\s*/.exec(text.slice(index));
    if (withBlock) {
      index = closing(index + withBlock[0].length, '{', '}');
    }
    return expressionEnd(text, index);
  }
  if (command === '\\relative' || command === '\\fixed' || command === '\\transpose') {
    let index = start + command.length;
    const pitches = command === '\\transpose' ? 2 : command === '\\fixed' ? 1 : 0;
    for (let one = 0; one < pitches; one++) {
      index = word(skip(index));
    }
    /* \relative takes a pitch where one is written before its music */
    const next = skip(index);
    if (command === '\\relative' && /^[a-z]/.test(text.slice(next))) {
      index = word(next);
    }
    return expressionEnd(text, index);
  }
  return word(start);
}
