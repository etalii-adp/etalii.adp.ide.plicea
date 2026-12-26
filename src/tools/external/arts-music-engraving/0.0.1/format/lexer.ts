/* The lexer of LilyPond's language (etalii.adp spec 120, research R1). LilyPond reads a text in modes: the same
   characters are a note and its octave marks in music (`c'4`), a syllable in lyrics (`Twin4`), and a word of text in a
   markup (`Hello,`). Which mode a part is in follows from the commands before it (`\lyricmode`, `\addlyrics`,
   `\lyricsto`, `\markup`), and where a markup ends follows from how many arguments its commands take. That is more
   than the grammar of grammar.ts can say, so this lexer says it, and hands the parser of @etalii/lark one token for
   every sign, with its offsets in the text: grammar.ts then says how the signs nest.

   A value of Scheme (`#'(1 . 2)`, `##f`, `#(set-paper-size "a4")`) is one token, from its `#` or `$` to its end, and so
   is a string between double quotes, over lines too. Spaces and comments (`% ...`, `%{ ... %}`) are no tokens; a write
   keeps them, as it changes only the text of the tokens it changes. */
import { Token } from '@etalii/lark';
import { present } from '../../../../../core/platform/present';

/* the kinds of token, as the grammar declares them */
export const TOKENS = [
  'COMMAND',
  'CMDSYM',
  'VOICESEP',
  'MARKUP',
  'MEND',
  'SCHEME',
  'STRING',
  'WORD',
  'LYRIC',
  'MWORD',
  'NUMBER',
  'LBRACE',
  'RBRACE',
  'LSIM',
  'RSIM',
  'LCHORD',
  'RCHORD',
  'ARTIC',
  'DIR',
  'SIGN',
  'BAD',
] as const;
export type TokenKind = (typeof TOKENS)[number];

/* How many arguments a command of markup takes, and of which kind: m a markup, l a list of markups, s a value (Scheme,
   a string or a word), b a block of music (\score). A command not listed takes none, as a markup held by a name does
   (`\markup \title`); inside braces the count does not matter, as the braces end the group. */
const SIGNATURES: Record<string, string> = {};
const sign = (args: string, ...names: string[]) => {
  names.forEach(name => (SIGNATURES[name] = args));
};
sign(
  'm',
  'bold',
  'box',
  'caps',
  'dynamic',
  'finger',
  'fontCaps',
  'huge',
  'italic',
  'large',
  'larger',
  'medium',
  'normal-size-sub',
  'normal-size-super',
  'normal-text',
  'normalsize',
  'number',
  'overtie',
  'roman',
  'sans',
  'serif',
  'small',
  'smallCaps',
  'smaller',
  'sub',
  'super',
  'teeny',
  'text',
  'tiny',
  'typewriter',
  'underline',
  'undertie',
  'upright',
  'tie',
  'center-align',
  'left-align',
  'right-align',
  'vcenter',
  'bracket',
  'circle',
  'ellipse',
  'hbracket',
  'oval',
  'parenthesize',
  'rounded-box',
  'transparent',
  'whiteout',
  'emptyMarkup',
  'markup',
);
sign(
  'l',
  'center-column',
  'column',
  'concat',
  'dir-column',
  'fill-line',
  'justify',
  'justify-line',
  'left-column',
  'line',
  'right-column',
  'wordwrap',
  'overlay',
  'first-visible',
  'wordwrap-lines',
  'justified-lines',
  'column-lines',
  'markuplist',
);
sign(
  'sm',
  'abs-fontsize',
  'fontsize',
  'magnify',
  'halign',
  'hcenter-in',
  'lower',
  'raise',
  'pad-around',
  'pad-markup',
  'pad-x',
  'rotate',
  'translate',
  'translate-scaled',
  'scale',
  'with-url',
  'with-link',
  'with-color',
  'override',
  'replace',
  'page-link',
);
sign('sl', 'override-lines', 'table', 'map-markup-commands');
sign(
  's',
  'simple',
  'hspace',
  'vspace',
  'justify-field',
  'justify-string',
  'wordwrap-field',
  'wordwrap-string',
  'draw-dashed-line',
  'draw-dotted-line',
  'draw-line',
  'polygon',
  'postscript',
  'triangle',
  'stencil',
  'musicglyph',
  'rest',
  'accidental',
  'char',
  'fret-diagram',
  'fret-diagram-terse',
  'fret-diagram-verbose',
  'fromproperty',
  'lookup',
  'markalphabet',
  'markletter',
  'slashed-digit',
  'backslashed-digit',
  'tied-lyric',
  'verbatim-file',
  'harp-pedal',
  'left-brace',
  'right-brace',
  'compound-meter',
  'string-lines',
);
sign('mm', 'combine', 'fraction', 'with-outline', 'auto-footnote', 'footnote');
sign('ss', 'note', 'rest-by-number', 'path', 'woodwind-diagram', 'customTabClef');
sign('sss', 'note-by-number', 'arrow-head', 'beam', 'draw-circle', 'draw-squiggle-line', 'epsfile', 'filled-box');
sign('ssm', 'general-align', 'pad-to-box', 'with-dimensions', 'with-dimension');
sign('ssmm', 'put-adjacent');
sign('sssmm', 'align-on-other', 'fill-with-pattern');
sign('sssm', 'pattern');
sign('smm', 'page-ref');
sign('b', 'score');

/* the commands after which the next group is lyrics, and those after which it is music again */
const LYRIC_COMMANDS = new Set(['lyricmode', 'addlyrics', 'lyrics', 'lyricsto']);
const MUSIC_COMMANDS = new Set(['notemode', 'chordmode', 'drummode', 'chords', 'drums']);
/* figured bass, where `<6 4+> <_>` are figures, not notes with articulations */
const FIGURE_COMMANDS = new Set(['figuremode', 'figures']);

const LETTER = /[A-Za-z\u0080-\uffff]/;
const COMMAND_AT = /\\[A-Za-z\u0080-\uffff]+(?:[-_][A-Za-z\u0080-\uffff]+)*/y;
const WORD_AT = /[A-Za-z\u0080-\uffff](?:[-_]?[A-Za-z\u0080-\uffff])*/y;
const NUMBER_AT = /\d+(?:\.\d+)?/y;
const INTEGER_AT = /\d+/y;
const LYRIC_AT = /[^\s\d\\"{}#$%][^\s\d\\"{}%]*/y;
const MWORD_AT = /[^\s{}"\\#$%]+/y;
const ARTIC_AT = /[-_^][.\->^+!_|]/y;
const SIGNS = "'.,=|~:!?*/+[]()";

type Mode = 'music' | 'figures' | 'lyrics' | 'markup';
/* a group that is open, with the mode it was opened in and the one inside it; a group of music opened by \score in a
   markup returns to that markup when it closes */
interface Group {
  readonly closer: 'RBRACE' | 'RSIM';
  readonly inside: Mode;
}
/* what a markup still waits for: a group of braces takes anything until it closes, a command the arguments it takes */
type Frame = { readonly group: true } | { readonly group: false; needs: string[] };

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
