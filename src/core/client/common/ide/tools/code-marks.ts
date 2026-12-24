/* Where things are in a text that shows in the text editor (etalii.adp spec 126, contracts/page-language.md): what a
   language service found, as the pieces of lines that are underlined, and a place of the pointer or the cursor as a
   line and a column. Lines and columns count from 1, as a language service names them; a column on the page counts
   letters from 0, with a tab as wide as the editor draws it. Nothing here reads the page. */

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
}
/** A piece of one line that is underlined: its line from 1, where it starts on the page and how many letters wide. */
export interface Underline {
  readonly line: number;
  readonly from: number;
  readonly length: number;
  readonly severity: Found['severity'];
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

/** What is underlined of a text: a piece for each line a finding reaches over, at least a letter wide, the worst last
    so that it is drawn over the others. A finding beyond the text, as of a text that is another by now, is left out. */
export function underlinesOf(text: string, found: readonly Found[]): Underline[] {
  const lines = linesIn(text);
  const pieces: Underline[] = [];
  for (const one of [...found].sort((a, b) => ORDER[a.severity] - ORDER[b.severity])) {
    const last = Math.min(Math.max(one.endLine, one.line), lines.length);
    for (let line = one.line; line >= 1 && line <= last && pieces.length < MOST; line++) {
      const of = lines[line - 1];
      const from = line === one.line ? onPage(of, one.column) : 0;
      const to = line === one.endLine ? onPage(of, one.endColumn) : onPage(of, of.length + 1);
      pieces.push({ line, from, length: Math.max(to - from, 1), severity: one.severity });
    }
  }
  return pieces;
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
