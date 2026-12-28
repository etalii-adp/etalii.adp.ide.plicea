/* The Markdown of a note, read line by line: what a note needs of it, and no more. A line is plain text, a bullet, a
   numbered item, a checkbox or a heading, at an indentation; within a line, text can be bold, italic, underlined,
   struck through or code. Reading it changes nothing: markdown.tsx draws what is read here. */
import { nth, present } from '../../../../../platform/present';

export interface Span {
  readonly text: string;
  readonly bold?: true;
  readonly italic?: true;
  readonly underline?: true;
  readonly strike?: true;
  readonly code?: true;
}
type Style = Omit<Span, 'text'>;

/* indent counts the steps a line is in from the left; box is the place of a checkbox among the checkboxes of the text,
   from 0 */
export type Line =
  | { readonly kind: 'blank' }
  | { readonly kind: 'text' | 'bullet'; readonly indent: number; readonly spans: readonly Span[] }
  | { readonly kind: 'number'; readonly indent: number; readonly number: string; readonly spans: readonly Span[] }
  | {
      readonly kind: 'check';
      readonly indent: number;
      readonly checked: boolean;
      readonly box: number;
      readonly spans: readonly Span[];
    }
  | { readonly kind: 'heading'; readonly indent: number; readonly level: 1 | 2 | 3; readonly spans: readonly Span[] };

/* one step in: two spaces, or a tab */
export const STEP = '  ';
/* how many steps the white space a line starts with is */
export const stepsOf = (lead: string): number => {
  let steps = 0;
  let spaces = 0;
  for (const character of lead) {
    if (character === '\t') {
      steps++;
      spaces = 0;
    } else if (++spaces === STEP.length) {
      steps++;
      spaces = 0;
    }
  }
  return steps;
};

/* what a line starts with when it is a checkbox, a bullet or a numbered item: its white space, its marker with the
   space after it, and for a checkbox what is between the brackets */
export const MARKER = /^([ \t]*)(?:([-*+]) \[([ xX])\] |([-*+]) |(\d{1,3})([.)]) )/;

/* the marks that set a part of a line apart, in the order they are looked for where two start at the same place */
const MARKS: ReadonlyArray<readonly [RegExp, keyof Style | 'both']> = [
  [/`([^`]+)`/, 'code'],
  [/\*\*\*(?=\S)(.+?)(?<=\S)\*\*\*/, 'both'],
  [/\*\*(?=\S)(.+?)(?<=\S)\*\*/, 'bold'],
  [/__(?=\S)(.+?)(?<=\S)__/, 'bold'],
  [/<u>(.+?)<\/u>/, 'underline'],
  [/~~(?=\S)(.+?)(?<=\S)~~/, 'strike'],
  [/\*(?=\S)(.+?)(?<=\S)\*/, 'italic'],
  [/(?<![\p{L}\p{N}])_(?=\S)(.+?)(?<=\S)_(?![\p{L}\p{N}])/u, 'italic'],
];
/* a mark with a backslash before it is the character itself; it is set aside while the marks are looked for */
const ESCAPED = /\\([\\*_~`<])/g;
const KEPT = '*_~`<\\';
const FIRST = 0xe000;
const aside = (text: string): string =>
  text.replace(ESCAPED, (_all, character: string) => String.fromCharCode(FIRST + KEPT.indexOf(character)));
const back = (text: string): string => text.replace(/[-]/g, character => nth(KEPT, character.charCodeAt(0) - FIRST));

function spansOf(text: string, style: Style, into: Span[]): void {
  while (text) {
    let found: RegExpExecArray | null = null;
    let as: keyof Style | 'both' | null = null;
    for (const [mark, sets] of MARKS) {
      const match = mark.exec(text);
      if (match && (!found || match.index < found.index)) {
        found = match;
        as = sets;
      }
    }
    if (!found || !as) {
      break;
    }
    if (found.index) {
      into.push({ ...style, text: back(text.slice(0, found.index)) });
    }
    if (as === 'code') {
      into.push({ ...style, code: true, text: back(nth(found, 1)) });
    } else {
      spansOf(nth(found, 1), as === 'both' ? { ...style, bold: true, italic: true } : { ...style, [as]: true }, into);
    }
    text = text.slice(found.index + found[0].length);
  }
  if (text) {
    into.push({ ...style, text: back(text) });
  }
}
/* a line of text as the parts it is made of, each with how it is set */
export function inline(text: string): Span[] {
  const spans: Span[] = [];
  spansOf(aside(text), {}, spans);
  return spans;
}

/* the lines of a Markdown text */
export function read(markdown: string): Line[] {
  let boxes = 0;
  return markdown
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line): Line => {
      if (!line.trim()) {
        return { kind: 'blank' };
      }
      const match = MARKER.exec(line);
      if (match) {
        const indent = stepsOf(nth(match, 1));
        const spans = inline(line.slice(match[0].length));
        if (match[2]) {
          return { kind: 'check', indent, checked: match[3] !== ' ', box: boxes++, spans };
        }
        return match[4]
          ? { kind: 'bullet', indent, spans }
          : { kind: 'number', indent, number: nth(match, 5) + nth(match, 6), spans };
      }
      const lead = present(/^[ \t]*/.exec(line), '/^[ \\t]*/.exec(line)')[0];
      const rest = line.slice(lead.length);
      const heading = /^(#{1,3}) +(?! )(.*)$/.exec(rest);
      return heading
        ? {
            kind: 'heading',
            indent: stepsOf(lead),
            level: nth(heading, 1).length as 1 | 2 | 3,
            spans: inline(nth(heading, 2)),
          }
        : { kind: 'text', indent: stepsOf(lead), spans: inline(rest) };
    });
}

/* the text with one of its checkboxes ticked or cleared: the one at a place among the checkboxes, from 0 */
export function tick(markdown: string, box: number, checked: boolean): string {
  let at = 0;
  return markdown
    .split('\n')
    .map(line => {
      const match = MARKER.exec(line);
      if (!match?.[2] || at++ !== box) {
        return line;
      }
      const bracket = nth(match, 1).length + 2;
      return line.slice(0, bracket + 1) + (checked ? 'x' : ' ') + line.slice(bracket + 2);
    })
    .join('\n');
}
