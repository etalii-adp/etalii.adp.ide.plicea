/* A requirement document as its Markdown file holds it (etalii.adp definitions/designers/hierarchical-requirement.md):
   the envelope on line 1, the mark line on line 2, the bullets under the heading Requirements, each an item or a
   requirement, and the bullets under the heading Assessments. Reading never fails on a fault at one bullet: it is a
   finding there, its lines are kept, and every other entry stays readable. Everything outside the bullets is kept
   as it is and never read. Nothing here knows a page, a disk or Plicea. */
import { nth } from '../../../../../core/platform/present';

/* the designer type a requirement document names on its first line, and that line as the designer writes it */
export const ORIGIN = 'etalii/hierarchical-requirement';
export const ENVELOPE = `<!-- ded: 0.2 designer: ${ORIGIN} -->`;
/* the version of DED the designer reads; a later one opens read-only */
export const DED = [0, 2];

/* a line of the file with what ends it, so that a file is written back with the line endings it has */
export interface Line {
  text: string;
  eol: string;
}

/* The lines of a text, each with the line break that ends it. */
export function linesOf(text: string): Line[] {
  const lines: Line[] = [];
  const pattern = /(?<![^\r\n])([^\r\n]*)(\r\n|\n|\r|$)/g;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    if (match[0] === '') {
      break;
    }
    lines.push({ text: nth(match, 1), eol: nth(match, 2) });
    if (match[2] === '') {
      break;
    }
  }
  return lines;
}
export const textOf = (lines: readonly Line[]): string => lines.map(line => line.text + line.eol).join('');

/* a trailing word of a bullet's first line: a tag, a category or a state, as it is written */
export interface Word {
  kind: 'tag' | 'category' | 'state';
  name: string;
  text: string;
}

export interface Entry {
  /* an item holds requirements and further items; a requirement holds nothing */
  item: boolean;
  /* its number as written, a placeholder (ITEM-NEW, REQ-NEW) included */
  number: string;
  placeholder: boolean;
  /* what a gesture names it by: its number where no earlier entry carries it, otherwise line/<n>, for this reading only */
  id: string;
  title: string;
  words: Word[];
  tags: string[];
  category?: string | undefined;
  state?: string | undefined;
  description: string;
  /* where its bullet stands (from 0), how it is written, and the column its text starts at */
  line: number;
  indent: string;
  column: number;
  marker: string;
  gap: string;
  textColumn: number;
  /* the line after its description, and the line after everything nested in it */
  ownEnd: number;
  end: number;
  parent: Entry | null;
}

export type AssessmentKind = 'Question' | 'Remark' | 'Warning' | 'Idea';
export const ASSESSMENT_KINDS: readonly AssessmentKind[] = ['Question', 'Remark', 'Warning', 'Idea'];

export interface Assessment {
  /* its place among the assessments, for this reading only */
  id: string;
  kind: AssessmentKind;
  /* the number it is about, as written */
  about: string;
  text: string;
  detail: string;
  resolved: boolean;
  /* the character in its checkbox, or null where it is written without one */
  box: string | null;
  line: number;
  indent: string;
  column: number;
  marker: string;
  gap: string;
  textColumn: number;
  end: number;
}

export type Severity = 'error' | 'warning' | 'info';
export interface Finding {
  code: string;
  severity: Severity;
  message: string;
  /* the line it stands at, from 1; 0 where it stands at none */
  line: number;
  /* the entry it stands at, by its id, or empty */
  entry: string;
}

export interface Body {
  lines: Line[];
  /* the line ending a new line is written with: the file's own */
  eol: string;
  /* why nothing can be changed, or empty */
  readOnly: string;
  mark: { line: number; lastItem: string; lastRequirement: string } | null;
  /* the document's title: its first heading of level 1, or empty */
  title: string;
  /* the ids Plicea's links know entries by, by their numbers, and the line that keeps them, or -1 */
  links: Map<string, string>;
  linksAt: number;
  /* the lines of the headings Requirements and Assessments (-1 where there is none) and where their sections end */
  requirementsAt: number;
  requirementsEnd: number;
  assessmentsAt: number;
  assessmentsEnd: number;
  /* every item and requirement, in the order of the file */
  entries: Entry[];
  assessments: Assessment[];
  findings: Finding[];
}

export const ENVELOPE_LINE = /^\uFEFF?<!--\s*ded:\s*(\d+)\.(\d+)\s+designer:\s*(\S+)\s*-->\s*$/;
/* the ids of linked entries, on a comment line of their own above the Requirements: Plicea's, and prose to others */
export const LINKS_LINE = /^<!--\s*links:((?:\s+(?:ITEM|REQ)-\d+=[0-9a-z]+)*)\s*-->\s*$/;
export const MARK_LINE = /^<!--\s*last:\s*(?:(ITEM-\d+)\s*)?(?:(REQ-\d+)\s*)?-->\s*$/;
const HEADING = /^ {0,3}(#{1,6})[ \t]+(?![ \t])(.*)$/;
/* the #s a heading may be closed with, and the blanks a line may end with */
const CLOSING = /(?<![ \t])[ \t]+#+$/;
export const BLANKS = /(?<![ \t])[ \t]+$/;
const FENCE = /^[ \t]*(`{3,}|~{3,})/;
export const BULLET = /^([ \t]*)([-*+])([ \t]+)(?![ \t])(.*)$/;
export const ITEM_LINE = /^(ITEM-(?:\d+|NEW))(?:[ \t]+|$)(?![ \t])(.*)$/;
export const ITEM_WORD = /^#[^\s#]+$/;
export const REQUIREMENT_LINE = /^(REQ-(?:\d+|NEW))(?:[ \t]+|$)(?![ \t])(.*)$/;
export const REQUIREMENT_WORD = /^(?:#[^\s#]+|category:\S+|state:\S+)$/;
/* what follows a number, as a title and the words it ends with; the first word is always the title's */
export function titleAndWords(rest: string, word: RegExp): { title: string; words: string } {
  const parts = rest.replace(BLANKS, '').split(/([ \t]+)/);
  let end = parts.length;
  while (end > 1 && word.test(nth(parts, end - 1))) {
    end -= 2;
  }
  return { title: parts.slice(0, end).join(''), words: parts.slice(end).join('') };
}
export const ASSESSMENT_LINE =
  /^(?:\[([ xX])\][ \t]+)?(Question|Remark|Warning|Idea)[ \t]+([^\s:]+):[ \t]*(?![ \t])(.*)$/i;
/* a number in square brackets that is no link with a target */
export const REFERENCE = /\[((?:ITEM|REQ)-\d+)\](?!\()/g;

/* the column a run of spaces and tabs ends at: a tab counts as four columns */
export const columnOf = (space: string): number => Array.from(space).reduce((at, c) => at + (c === '\t' ? 4 : 1), 0);

/* a line without the first columns of its indentation, as a description is read */
export function outdented(text: string, columns: number): string {
  let at = 0;
  let column = 0;
  while (at < text.length && column < columns && (text[at] === ' ' || text[at] === '\t')) {
    column += text[at] === '\t' ? 4 : 1;
    at++;
  }
  return text.slice(at);
}

export const lowerAscii = (text: string): string => text.replace(/[A-Z]/g, letter => letter.toLowerCase());
export const sameName = (a: string, b: string): boolean => lowerAscii(a) === lowerAscii(b);

/* the count a number carries: 12 of REQ-0012, 0 of a placeholder or of nothing */
export const countOf = (number: string | undefined): number => {
  const match = /^(?:ITEM|REQ)-(\d+)$/.exec(number ?? '');
  return match ? Number(match[1]) : 0;
};
export const numberOf = (item: boolean, count: number): string =>
  (item ? 'ITEM-' : 'REQ-') + String(count).padStart(4, '0');

/* The words an entry states after its title. */
export function wordsOf(run: string): Word[] {
  return run
    .split(/[ \t]+/)
    .filter(Boolean)
    .map(text =>
      text.startsWith('#')
        ? { kind: 'tag' as const, name: text.slice(1), text }
        : text.startsWith('category:')
          ? { kind: 'category' as const, name: text.slice(9), text }
          : { kind: 'state' as const, name: text.slice(6), text },
    );
}

export interface Frame {
  column: number;
  entry: Entry | null;
  nested: boolean;
  first: number;
  last: number;
  described: number;
}

/* which lines stand in a fenced block, and the headings outside them */
export function outline(lines: readonly Line[]): {
  fenced: boolean[];
  headings: Array<{ line: number; level: number; text: string }>;
} {
  const fenced: boolean[] = [];
  const headings: Array<{ line: number; level: number; text: string }> = [];
  let open: string | null = null;
  lines.forEach((line, at) => {
    const fence = FENCE.exec(line.text)?.[1];
    if (open) {
      fenced[at] = true;
      if (fence && fence.startsWith(nth(open, 0)) && fence.length >= open.length && line.text.trim() === fence) {
        open = null;
      }
      return;
    }
    if (fence) {
      open = fence;
      fenced[at] = true;
      return;
    }
    fenced[at] = false;
    const heading = HEADING.exec(line.text);
    if (heading) {
      headings.push({
        line: at,
        level: nth(heading, 1).length,
        text: nth(heading, 2).replace(BLANKS, '').replace(CLOSING, '').trim(),
      });
    }
  });
  return { fenced, headings };
}
