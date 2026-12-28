/* What the buttons and keys of a note do to its Markdown while it is typed: each takes the text with what is selected
   in it, and gives both as they are afterwards. Nothing here knows of a page. */
import { MARKER, STEP } from './markdown.ts';
import { present } from '../../../../../platform/present';

/* a text, and the part of it that is selected: from a place up to another, the same place twice for a caret */
export interface Typed {
  readonly text: string;
  readonly from: number;
  readonly to: number;
}

/* Whether a mark stands at a place of the text, read forwards (1) or backwards (-1) from there. A mark of asterisks is
   one or two of however many stand there: one asterisk is there when their number is odd, as in *italic* and
   ***both***, and two are there in a run of two or three. */
function ends(text: string, at: number, way: 1 | -1, mark: string): boolean {
  if (!/^\*+$/.test(mark)) {
    return way > 0 ? text.startsWith(mark, at) : text.slice(Math.max(0, at - mark.length), at) === mark;
  }
  let run = 0;
  while (text[way > 0 ? at + run : at - 1 - run] === '*') {
    run++;
  }
  return mark.length === 1 ? run % 2 === 1 : run === 2 || run === 3;
}

/* Sets what is selected apart with a mark before and after it, such as ** for bold, or takes the marks away when they
   are there already, inside the selection or right around it. With nothing selected the marks are put in with the caret
   between them. */
export function wrap({ text, from, to }: Typed, open: string, close = open): Typed {
  const inner = text.slice(from, to);
  if (inner.length >= open.length + close.length && ends(inner, 0, 1, open) && ends(inner, inner.length, -1, close)) {
    const bare = inner.slice(open.length, inner.length - close.length);
    return { text: text.slice(0, from) + bare + text.slice(to), from, to: from + bare.length };
  }
  if (ends(text, from, -1, open) && ends(text, to, 1, close)) {
    return {
      text: text.slice(0, from - open.length) + inner + text.slice(to + close.length),
      from: from - open.length,
      to: to - open.length,
    };
  }
  return {
    text: text.slice(0, from) + open + inner + close + text.slice(to),
    from: from + open.length,
    to: to + open.length,
  };
}

/* the lines the selection touches: where the first starts and the last ends */
const span = ({ text, from, to }: Typed): [start: number, end: number] => {
  const start = text.lastIndexOf('\n', from - 1) + 1;
  const last = to > from && text[to - 1] === '\n' ? to - 1 : to;
  const end = text.indexOf('\n', last);
  return [start, end < 0 ? text.length : end];
};
/* the same text with the lines the selection touches changed one by one; everything that was touched is selected
   afterwards, and a caret stays where it was in its line */
function lines(typed: Typed, change: (line: string) => string): Typed {
  const [start, end] = span(typed);
  const before = typed.text.slice(start, end);
  const after = before.split('\n').map(change).join('\n');
  const text = typed.text.slice(0, start) + after + typed.text.slice(end);
  if (typed.from !== typed.to) {
    return { text, from: start, to: start + after.length };
  }
  const caret = Math.max(start, typed.from + after.length - before.length);
  return { text, from: caret, to: caret };
}

const MARKERS = { bullet: '- ', check: '- [ ] ' } as const;
/* Makes the lines that are touched bullets or checkboxes, each where it is indented; when all of them are that already,
   they become plain lines again. A numbered item or the other kind of item is changed into what was asked for. */
export function list(typed: Typed, kind: keyof typeof MARKERS): Typed {
  const [start, end] = span(typed);
  const touched = typed.text
    .slice(start, end)
    .split('\n')
    .filter(line => line.trim());
  const is = (line: string): boolean => {
    const match = MARKER.exec(line);
    return !!match && (kind === 'check' ? !!match[2] : !!match[4]);
  };
  const all = touched.length > 0 && touched.every(is);
  return lines(typed, line => {
    if (!line.trim() && touched.length) {
      return line;
    }
    const match = MARKER.exec(line);
    const lead = present(/^[ \t]*/.exec(line), '/^[ \\t]*/.exec(line)')[0];
    const rest = match ? line.slice(match[0].length) : line.slice(lead.length);
    return lead + (all ? '' : MARKERS[kind]) + rest;
  });
}

/* moves the lines that are touched one step in, or one step out */
export function indent(typed: Typed, by: 1 | -1): Typed {
  return lines(typed, line =>
    by > 0 ? (line.trim() ? STEP + line : line) : line.startsWith('\t') ? line.slice(1) : line.replace(/^ {1,2}/, ''),
  );
}

/* What Enter does in a list: the next line starts as the one the caret is in, with a bullet, an empty checkbox or the
   next number, as far in. On an item with nothing in it, Enter ends the list: the marker goes. Null where Enter is just
   a new line. */
export function enter(typed: Typed): Typed | null {
  if (typed.from !== typed.to) {
    return null;
  }
  const { text, from } = typed;
  const start = text.lastIndexOf('\n', from - 1) + 1;
  const upTo = text.slice(start, from);
  const match = MARKER.exec(upTo);
  if (!match) {
    return null;
  }
  const end = text.indexOf('\n', from);
  const line = text.slice(start, end < 0 ? text.length : end);
  if (!line.slice(match[0].length).trim()) {
    return { text: text.slice(0, start) + text.slice(start + line.length), from: start, to: start };
  }
  const next =
    '\n' +
    match[1] +
    (match[2] ? `${match[2]} [ ] ` : match[4] ? `${match[4]} ` : `${Number(match[5]) + 1}${match[6]} `);
  return { text: text.slice(0, from) + next + text.slice(from), from: from + next.length, to: from + next.length };
}
