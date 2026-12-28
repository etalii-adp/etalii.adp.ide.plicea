/* Where things are in a text that shows in the text editor (etalii.adp spec 126, contracts/page-language.md): what a
   language service found, as the pieces of lines that are underlined, and a place of the pointer or the cursor as a
   line and a column. Lines and columns count from 1, as a language service names them; a column on the page counts
   letters from 0, with a tab as wide as the editor draws it. Nothing here reads the page. */
import { nth } from '../../../../platform/present';

/* how wide the editor draws a tab (tools.css, .code: tab-size) */
export const TAB = 2;

/** What a language service found in a text, as the editor is handed it. */
export interface Found {
  readonly line: number;
  readonly column: number;
  readonly endLine: number;
  readonly endColumn: number;
  readonly severity: 'error' | 'warning' | 'remark';
  readonly message: string;
  readonly code?: string;
  readonly hint?: boolean;
  readonly unneeded?: boolean;
  readonly deprecated?: boolean;
}
/** How a finding is drawn, as a JetBrains IDE draws it: a wave under an error (red), a warning (yellow) and a remark
    (green); a short dotted line under the first letters of a hint; what is not needed faded, with no line; and what
    is not to be used any more struck through. */
export type Look = 'error' | 'warning' | 'remark' | 'hint' | 'unneeded' | 'deprecated';
export const lookOf = (found: Found): Look =>
  found.severity === 'error'
    ? 'error'
    : found.deprecated
      ? 'deprecated'
      : found.unneeded
        ? 'unneeded'
        : found.hint
          ? 'hint'
          : found.severity;
/* how many letters a hint is underlined */
const HINT_LETTERS = 2;
/** A piece of one line that is underlined: its line from 1, where it starts on the page and how many letters wide. */
export interface Underline {
  readonly line: number;
  readonly from: number;
  readonly length: number;
  readonly look: Look;
}

export const linesIn = (text: string): string[] => text.split('\n').map(line => line.replace(/\r$/, ''));

/** Where a column of a line is on the page, in letters from 0: a tab reaches to the next place a tab ends at. */
export function onPage(line: string, column: number): number {
  let at = 0;
  const end = Math.min(Math.max(column - 1, 0), line.length);
  for (let index = 0; index < end; index++) {
    at = line[index] === '\t' ? at + TAB - (at % TAB) : at + 1;
  }
  return at;
}
/** The column of a line that is at a place on the page: the one after its last letter where the place is beyond it. */
export function columnAt(line: string, page: number): number {
  let at = 0;
  for (let index = 0; index < line.length; index++) {
    const next = line[index] === '\t' ? at + TAB - (at % TAB) : at + 1;
    if (page < next) {
      return index + 1;
    }
    at = next;
  }
  return line.length + 1;
}

/* the most that is underlined of one text: a file with more findings than that shows the first of them */
const MOST = 2000;
const ORDER = { remark: 0, warning: 1, error: 2 } as const;
/* the looks from the least to the worst: of two at one place, the worse is drawn over the other */
const LOOKS: readonly Look[] = ['unneeded', 'deprecated', 'hint', 'remark', 'warning', 'error'];

/** What is underlined of a text: a piece for each line a finding reaches over, at least a letter wide, the worst last
    so that it is drawn over the others; two findings that look the same at the same place are one piece, and a wave
    takes the place of a lesser wave it covers wholly. A line's piece begins at its first letter, not in the space
    before it. A finding beyond the text, as of a text that is another by now, is left out. */
export function underlinesOf(text: string, found: readonly Found[]): Underline[] {
  const lines = linesIn(text);
  const pieces: Underline[] = [];
  const drawn = new Set<string>();
  const looked = found.map(one => ({ one, look: lookOf(one) }));
  for (const { one, look } of looked.sort((a, b) => LOOKS.indexOf(a.look) - LOOKS.indexOf(b.look))) {
    const last = Math.min(Math.max(one.endLine, one.line), lines.length);
    for (let line = one.line; line >= 1 && line <= last && pieces.length < MOST; line++) {
      const of = nth(lines, line - 1);
      const indent = of.length - of.trimStart().length;
      if (line !== one.line && line !== one.endLine && !of.trim()) {
        continue;
      }
      const from = line === one.line ? onPage(of, one.column) : onPage(of, indent + 1);
      const to = line === one.endLine ? onPage(of, one.endColumn) : onPage(of, of.trimEnd().length + 1);
      const length = look === 'hint' ? Math.min(Math.max(to - from, 1), HINT_LETTERS) : Math.max(to - from, 1);
      const key = `${line}:${from}:${length}:${look}`;
      if (!drawn.has(key)) {
        drawn.add(key);
        pieces.push({ line, from, length, look });
      }
    }
  }
  /* a wave under a wave: the lesser of two at the very same letters is not drawn */
  const WAVES: readonly Look[] = ['remark', 'warning', 'error'];
  return pieces.filter(
    piece =>
      !WAVES.includes(piece.look) ||
      !pieces.some(
        other =>
          other !== piece &&
          other.line === piece.line &&
          other.from === piece.from &&
          other.length === piece.length &&
          WAVES.indexOf(other.look) > WAVES.indexOf(piece.look),
      ),
  );
}

/** What was found at a place: the findings that reach over it, the worst first. One that is no letter wide is at the
    letter it stands before. */
export function foundAt<F extends Found>(found: readonly F[], line: number, column: number): F[] {
  const after = (a: number, b: number, c: number, d: number): boolean => a > c || (a === c && b >= d);
  return found
    .filter(one => {
      const empty = one.line === one.endLine && one.column === one.endColumn;
      return (
        after(line, column, one.line, one.column) &&
        (empty ? line === one.line && column === one.column : after(one.endLine, one.endColumn, line, column + 1))
      );
    })
    .sort((a, b) => ORDER[b.severity] - ORDER[a.severity]);
}

/** The line and column of an offset into a text. */
export function placeOf(text: string, offset: number): { line: number; column: number } {
  const before = text.slice(0, Math.max(0, Math.min(offset, text.length)));
  const start = before.lastIndexOf('\n') + 1;
  let line = 1;
  for (let at = before.indexOf('\n'); at >= 0; at = before.indexOf('\n', at + 1)) {
    line++;
  }
  return { line, column: before.length - start + 1 };
}

/** Whether what was typed asks for what can be written there: a letter of a name, or the dot after one. */
export const asksToComplete = (typed: string | null | undefined): boolean =>
  !!typed && typed.length === 1 && /[\p{L}\p{N}_.$-]/u.test(typed);

/* a name as it is compared with what was typed of it: in small letters, without the quote it may begin with */
const bare = (name: string): string => name.toLowerCase().replace(/^["'`]/, '');

/** What can be written, narrowed to what was typed of it already: the ones that begin with it first, then the ones
    that hold it, each in the order the language service gave them. */
export function narrowed<I extends { readonly label: string }>(items: readonly I[], typed: string): I[] {
  const part = bare(typed.trim());
  if (!part) {
    return [...items];
  }
  const begins = items.filter(item => bare(item.label).startsWith(part));
  return [...begins, ...items.filter(item => !begins.includes(item) && bare(item.label).includes(part))];
}

/** What a language service says of a place, as it is read: most write it as Markdown, whose marks are taken out, so
    that a piece of code stands as its lines, a rule as an empty line, and what is bold or code within a line as its
    words. */
export function readable(text: string): string {
  const lines = text.split(/\r?\n/).flatMap(line => {
    if (/^\s*(```|~~~)/.test(line)) {
      return [];
    }
    if (/^\s*([-*_])\s*(\1\s*){2,}$/.test(line)) {
      return [''];
    }
    return [
      line
        .replace(/\*\*([^*\n]+)\*\*/g, '$1')
        .replace(/`([^`\n]+)`/g, '$1')
        .replace(/\\([_*`[\]()#<>-])/g, '$1'),
    ];
  });
  const kept: string[] = [];
  for (const line of lines) {
    if (line.trim() || kept.at(-1)?.trim()) {
      kept.push(line);
    }
  }
  while (kept.length && !kept.at(-1)?.trim()) {
    kept.pop();
  }
  return kept.join('\n');
}
