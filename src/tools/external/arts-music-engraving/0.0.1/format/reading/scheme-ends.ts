/* Where a string and a value of Scheme end in the text of a LilyPond file. */
import { LETTER } from './lexer';
import { present } from '../../../../../../core/platform/present';

/** Finds the ends of what starts at a place of a text. */
export function endsIn(text: string): {
  readonly stringEnd: (from: number) => number;
  readonly datumEnd: (from: number) => number;
} {
  const stringEnd = (from: number): number => {
    let i = from + 1;
    while (i < text.length) {
      const char = text[i];
      if (char === '\\') {
        i += 2;
      } else if (char === '"') {
        return i + 1;
      } else {
        i++;
      }
    }
    return text.length;
  };

  /* where a value of Scheme that starts at from ends */
  const datumEnd = (from: number): number => {
    let i = from;
    const char = text[i];
    if (char === undefined) {
      return i;
    }
    if (char === '(') {
      return listEnd(i + 1, ')');
    }
    if (char === "'" || char === '`') {
      return datumEnd(i + 1);
    }
    if (char === ',') {
      return datumEnd(text[i + 1] === '@' ? i + 2 : i + 1);
    }
    if (char === '"') {
      return stringEnd(i);
    }
    if (char === '#') {
      const next = text[i + 1];
      if (next === '(') {
        return listEnd(i + 2, ')');
      }
      if (next === '{') {
        return embeddedEnd(i + 2);
      }
      if (next === '\\') {
        i += 3;
        while (
          i < text.length &&
          LETTER.test(present(text[i], 'text[i]')) &&
          LETTER.test(present(text[i - 1], 'text[i - 1]'))
        ) {
          i++;
        }
        return i;
      }
      if (next === '|') {
        const close = text.indexOf('|#', i + 2);
        return close < 0 ? text.length : datumEnd(close + 2);
      }
    }
    while (i < text.length && !/[\s()"';{}]/.test(present(text[i], 'text[i]'))) {
      i++;
    }
    return i;
  };
  const listEnd = (from: number, closer: string): number => {
    let i = from;
    while (i < text.length) {
      const char = present(text[i], 'text[i]');
      if (char === closer) {
        return i + 1;
      }
      if (/\s/.test(char)) {
        i++;
      } else if (char === ';') {
        const close = text.indexOf('\n', i);
        i = close < 0 ? text.length : close;
      } else if (char === '#' && text[i + 1] === '|') {
        const close = text.indexOf('|#', i + 2);
        i = close < 0 ? text.length : close + 2;
      } else if (char === ')' || char === '}') {
        return i + 1;
      } else {
        const end = datumEnd(i);
        i = end > i ? end : i + 1;
      }
    }
    return text.length;
  };
  /* music written inside Scheme (#{ ... #}), which may hold more of it */
  const embeddedEnd = (from: number): number => {
    let i = from;
    let depth = 1;
    while (i < text.length) {
      const char = text[i];
      if (char === '"') {
        i = stringEnd(i);
      } else if (char === '%' && text[i + 1] !== '}') {
        const close = text.indexOf('\n', i);
        i = close < 0 ? text.length : close;
      } else if (char === '#' && text[i + 1] === '{') {
        depth++;
        i += 2;
      } else if (char === '#' && text[i + 1] === '}') {
        depth--;
        i += 2;
        if (!depth) {
          return i;
        }
      } else {
        i++;
      }
    }
    return text.length;
  };
  return { stringEnd, datumEnd };
}
