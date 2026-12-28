/* Cuts the text of a LilyPond file into its words, by the mode the text is in. */
import { Token } from '@etalii/lark';
import {
  ARTIC_AT,
  COMMAND_AT,
  FIGURE_COMMANDS,
  type Frame,
  type Group,
  INTEGER_AT,
  LETTER,
  LYRIC_AT,
  LYRIC_COMMANDS,
  MUSIC_COMMANDS,
  MWORD_AT,
  type Mode,
  NUMBER_AT,
  SIGNATURES,
  SIGNS,
  type TokenKind,
  WORD_AT,
} from './lexer';
import { present } from '../../../../../../core/platform/present';

/* The tokens of a text. Every character is in a token, a space or a comment; a sign of no token of the language is a
   BAD token, which the parser then refuses with its place. */
export function lexLily(text: string): Token[] {
  const tokens: Token[] = [];
  let at = 0;
  let line = 1;
  let lineStart = 0;
  /* the groups open, the mode the next group opens in, and the markups being read (one inside another for \score) */
  const groups: Group[] = [];
  let pending: Mode | undefined;
  /* \lyricsto takes the name of a context before its music, which keeps what the next group will be */
  let lyricsTo = false as boolean;
  const markups: Frame[][] = [];
  /* a \score inside a markup: its next group is music, and when that group closes, the argument is there */
  let scoreNext = false;
  const scoreGroups: number[] = [];

  const mode = (): Mode =>
    markups.length && present(markupDepth.at(-1), 'markupDepth.at(-1)') >= groups.length
      ? 'markup'
      : (groups.at(-1)?.inside ?? 'music');
  /* the number of groups open when each markup began: the markup is what is read while no more are open than then */
  const markupDepth: number[] = [];

  const advance = (to: number) => {
    for (let i = at; i < to; i++) {
      if (text.charCodeAt(i) === 10) {
        line++;
        lineStart = i + 1;
      }
    }
    at = to;
  };
  const emit = (type: TokenKind, end: number) => {
    const startLine = line;
    const column = at - lineStart + 1;
    const start = at;
    advance(end);
    const token = new Token(type, text.slice(start, end), start, startLine, column, line, at - lineStart + 1, end);
    tokens.push(token);
    return token;
  };
  const emitEmpty = (type: TokenKind) => {
    tokens.push(new Token(type, '', at, line, at - lineStart + 1, line, at - lineStart + 1, at));
  };
  const match = (pattern: RegExp): number | undefined => {
    pattern.lastIndex = at;
    return pattern.exec(text) ? pattern.lastIndex : undefined;
  };

  /* A markup waits for one argument less; when it waits for nothing more, it ends, and so does the one it is in. */
  const filled = () => {
    const frames = markups.at(-1);
    if (!frames) {
      return;
    }
    const top = frames.at(-1);
    if (top && !top.group) {
      top.needs.shift();
    }
    settle();
  };
  const settle = () => {
    const frames = markups.at(-1);
    if (!frames) {
      return;
    }
    while (frames.length) {
      const top = present(frames.at(-1), 'frames.at(-1)');
      if (top.group || top.needs.length) {
        return;
      }
      frames.pop();
    }
    markups.pop();
    markupDepth.pop();
    emitEmpty('MEND');
  };
  /* what a command of markup waits for, once it has taken its own place */
  const markupCommand = (name: string) => {
    const frames = present(markups.at(-1), 'markups.at(-1)');
    const top = frames.at(-1);
    if (top && !top.group) {
      top.needs.shift();
    }
    const args = SIGNATURES[name] ?? '';
    if (args === 'b') {
      scoreNext = true;
    }
    if (args) {
      frames.push({ group: false, needs: Array.from(args) });
    }
    settle();
  };

  const skipSpace = (): boolean => {
    const char = text[at];
    if (char === undefined) {
      return false;
    }
    if (/\s/.test(char)) {
      let end = at + 1;
      while (end < text.length && /\s/.test(present(text[end], 'text[end]'))) {
        end++;
      }
      advance(end);
      return true;
    }
    if (char === '%') {
      if (text[at + 1] === '{') {
        const close = text.indexOf('%}', at + 2);
        advance(close < 0 ? text.length : close + 2);
      } else {
        const close = text.indexOf('\n', at);
        advance(close < 0 ? text.length : close);
      }
      return true;
    }
    return false;
  };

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

  const open = (type: 'LBRACE' | 'LSIM', length: number) => {
    const current = mode();
    let inside: Mode = current;
    if (current === 'markup' && scoreNext) {
      inside = 'music';
      scoreGroups.push(groups.length);
    } else if (pending) {
      inside = pending;
    }
    if (current === 'markup' && !scoreNext && type === 'LBRACE') {
      const frames = present(markups.at(-1), 'markups.at(-1)');
      const top = frames.at(-1);
      if (top && !top.group) {
        top.needs.shift();
      }
      frames.push({ group: true });
    }
    scoreNext = false;
    pending = undefined;
    lyricsTo = false;
    emit(type, at + length);
    groups.push({ closer: type === 'LBRACE' ? 'RBRACE' : 'RSIM', inside });
  };
  const close = (type: 'RBRACE' | 'RSIM', length: number) => {
    const inMarkup = mode() === 'markup';
    emit(type, at + length);
    if (inMarkup) {
      const frames = present(markups.at(-1), 'markups.at(-1)');
      if (frames.at(-1)?.group) {
        frames.pop();
      }
      if (groups.at(-1)?.closer === type) {
        groups.pop();
      }
      /* the group took its place in the markup when it opened */
      settle();
      return;
    }
    if (groups.at(-1)?.closer === type) {
      groups.pop();
    }
    /* the group of music of a \score in a markup has closed: that argument of the markup is there */
    if (scoreGroups.at(-1) === groups.length) {
      scoreGroups.pop();
      filled();
    }
  };

  /* a command: its token, and what it does to the modes */
  const command = (end: number) => {
    const name = text.slice(at + 1, end);
    const current = mode();
    if (name === 'markup' || name === 'markuplist') {
      if (current === 'markup') {
        emit('COMMAND', end);
        markupCommand(name);
        return;
      }
      emit('MARKUP', end);
      markups.push([{ group: false, needs: [name === 'markup' ? 'm' : 'l'] }]);
      markupDepth.push(groups.length);
      pending = undefined;
      return;
    }
    emit('COMMAND', end);
    if (current === 'markup') {
      markupCommand(name);
      return;
    }
    if (LYRIC_COMMANDS.has(name)) {
      pending = 'lyrics';
      lyricsTo = name === 'lyricsto';
    } else if (MUSIC_COMMANDS.has(name)) {
      pending = 'music';
    } else if (FIGURE_COMMANDS.has(name)) {
      pending = 'figures';
    } else if (name !== 'with' && name !== 'new' && name !== 'context') {
      pending = undefined;
      lyricsTo = false;
    }
  };

  while (at < text.length) {
    if (skipSpace()) {
      continue;
    }
    const char = present(text[at], 'text[at]');
    const current = mode();
    if (char === '#' || char === '$') {
      /* #@ and $@ splice a list in */
      const end = datumEnd(text[at + 1] === '@' ? at + 2 : at + 1);
      emit('SCHEME', Math.max(end, at + 1));
      if (current === 'markup') {
        filled();
      }
      continue;
    }
    if (char === '"') {
      emit('STRING', stringEnd(at));
      if (current === 'markup') {
        filled();
      }
      continue;
    }
    if (char === '\\') {
      const end = match(COMMAND_AT);
      if (end !== undefined) {
        command(end);
      } else if (text[at + 1] === '\\') {
        emit('VOICESEP', at + 2);
      } else {
        emit('CMDSYM', Math.min(at + 2, text.length));
      }
      continue;
    }
    if (char === '{') {
      open('LBRACE', 1);
      continue;
    }
    if (char === '}') {
      close('RBRACE', 1);
      continue;
    }
    if (current === 'markup') {
      emit('MWORD', present(match(MWORD_AT), 'match(MWORD_AT)'));
      filled();
      continue;
    }
    if (char === '<' && text[at + 1] === '<' && current !== 'lyrics') {
      open('LSIM', 2);
      continue;
    }
    if (char === '>' && text[at + 1] === '>' && current !== 'lyrics') {
      close('RSIM', 2);
      continue;
    }
    if (current === 'lyrics') {
      const word = match(LYRIC_AT);
      const end = word ?? at + 1;
      const value = text.slice(at, end);
      if (value === '<<') {
        open('LSIM', 2);
      } else if (value === '>>') {
        close('RSIM', 2);
      } else if (/\d/.test(char)) {
        emit('NUMBER', present(match(INTEGER_AT), 'match(INTEGER_AT)'));
      } else if (
        value === '=' ||
        (SIGNS.includes(char) &&
          tokens.at(-1)?.type === 'NUMBER' &&
          present(tokens.at(-1), 'tokens.at(-1)').endPos === at)
      ) {
        emit('SIGN', at + 1);
      } else {
        emit('LYRIC', end);
      }
      continue;
    }
    /* music, and figures */
    if (char === '<') {
      emit('LCHORD', at + 1);
      continue;
    }
    if (char === '>') {
      emit('RCHORD', at + 1);
      continue;
    }
    const word = match(WORD_AT);
    if (word !== undefined) {
      emit('WORD', word);
      if (!lyricsTo) {
        pending = pending === 'lyrics' ? undefined : pending;
      }
      lyricsTo = false;
      continue;
    }
    const number = match(NUMBER_AT);
    if (number !== undefined) {
      emit('NUMBER', number);
      continue;
    }
    const artic = current === 'figures' ? undefined : match(ARTIC_AT);
    if (artic !== undefined) {
      emit('ARTIC', artic);
      continue;
    }
    if (char === '-' || char === '_' || char === '^') {
      emit('DIR', at + 1);
      continue;
    }
    if (SIGNS.includes(char)) {
      emit('SIGN', at + 1);
      continue;
    }
    emit('BAD', at + 1);
  }
  /* a markup at the very end of the text ends with it */
  while (markups.length) {
    markups.pop();
    markupDepth.pop();
    emitEmpty('MEND');
  }
  return tokens;
}
