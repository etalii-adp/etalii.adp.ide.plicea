/* The lexer of LilyPond's language (etalii.adp spec 120, research R1). LilyPond reads a text in modes: the same
   characters are a note and its octave marks in music (`c'4`), a syllable in lyrics (`Twin4`), and a word of text in a
   markup (`Hello,`). Which mode a part is in follows from the commands before it (`\lyricmode`, `\addlyrics`,
   `\lyricsto`, `\markup`), and where a markup ends follows from how many arguments its commands take. That is more
   than the grammar of grammar.ts can say, so this lexer says it, and hands the parser of @etalii/lark one token for
   every sign, with its offsets in the text: grammar.ts then says how the signs nest.

   A value of Scheme (`#'(1 . 2)`, `##f`, `#(set-paper-size "a4")`) is one token, from its `#` or `$` to its end, and so
   is a string between double quotes, over lines too. Spaces and comments (`% ...`, `%{ ... %}`) are no tokens; a write
   keeps them, as it changes only the text of the tokens it changes. */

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
export const SIGNATURES: Record<string, string> = {};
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
export const LYRIC_COMMANDS: ReadonlySet<string> = new Set(['lyricmode', 'addlyrics', 'lyrics', 'lyricsto']);
export const MUSIC_COMMANDS: ReadonlySet<string> = new Set(['notemode', 'chordmode', 'drummode', 'chords', 'drums']);
/* figured bass, where `<6 4+> <_>` are figures, not notes with articulations */
export const FIGURE_COMMANDS: ReadonlySet<string> = new Set(['figuremode', 'figures']);

export const LETTER = /[A-Za-z\u0080-\uffff]/;
export const COMMAND_AT = /\\[A-Za-z\u0080-\uffff]+(?:[-_][A-Za-z\u0080-\uffff]+)*/y;
export const WORD_AT = /[A-Za-z\u0080-\uffff](?:[-_]?[A-Za-z\u0080-\uffff])*/y;
export const NUMBER_AT = /\d+(?:\.\d+)?/y;
export const INTEGER_AT = /\d+/y;
export const LYRIC_AT = /[^\s\d\\"{}#$%][^\s\d\\"{}%]*/y;
export const MWORD_AT = /[^\s{}"\\#$%]+/y;
export const ARTIC_AT = /[-_^][.\->^+!_|]/y;
export const SIGNS = "'.,=|~:!?*/+[]()";

export type Mode = 'music' | 'figures' | 'lyrics' | 'markup';
/* a group that is open, with the mode it was opened in and the one inside it; a group of music opened by \score in a
   markup returns to that markup when it closes */
export interface Group {
  readonly closer: 'RBRACE' | 'RSIM';
  readonly inside: Mode;
}
/* what a markup still waits for: a group of braces takes anything until it closes, a command the arguments it takes */
export type Frame = { readonly group: true } | { readonly group: false; needs: string[] };
