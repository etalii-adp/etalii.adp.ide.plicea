/* A requirement document as its Markdown file holds it (etalii.adp definitions/designers/hierarchical-requirement.md):
   the envelope on line 1, the mark line on line 2, the bullets under the heading Requirements, each an item or a
   requirement, and the bullets under the heading Assessments. Reading never fails on a fault at one bullet: it is a
   finding there, its lines are kept, and every other entry stays readable. Everything outside the bullets is kept
   as it is and never read. Nothing here knows a page, a disk or Plicea. */
import { present } from '../../../../../core/platform/present';

/* the designer type a requirement document names on its first line, and that line as the designer writes it */
export const ORIGIN = 'etalii/hierarchical-requirement';
export const ENVELOPE = `<!-- ded: 0.2 designer: ${ORIGIN} -->`;
/* the version of DED the designer reads; a later one opens read-only */
const DED = [0, 2];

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
    lines.push({ text: match[1], eol: match[2] });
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
  category?: string;
  state?: string;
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

const ENVELOPE_LINE = /^\uFEFF?<!--\s*ded:\s*(\d+)\.(\d+)\s+designer:\s*(\S+)\s*-->\s*$/;
/* the ids of linked entries, on a comment line of their own above the Requirements: Plicea's, and prose to others */
const LINKS_LINE = /^<!--\s*links:((?:\s+(?:ITEM|REQ)-\d+=[0-9a-z]+)*)\s*-->\s*$/;
const MARK_LINE = /^<!--\s*last:\s*(?:(ITEM-\d+)\s*)?(?:(REQ-\d+)\s*)?-->\s*$/;
const HEADING = /^ {0,3}(#{1,6})[ \t]+(?![ \t])(.*)$/;
/* the #s a heading may be closed with, and the blanks a line may end with */
const CLOSING = /(?<![ \t])[ \t]+#+$/;
const BLANKS = /(?<![ \t])[ \t]+$/;
const FENCE = /^[ \t]*(`{3,}|~{3,})/;
const BULLET = /^([ \t]*)([-*+])([ \t]+)(?![ \t])(.*)$/;
const ITEM_LINE = /^(ITEM-(?:\d+|NEW))(?:[ \t]+|$)(?![ \t])(.*)$/;
const ITEM_WORD = /^#[^\s#]+$/;
const REQUIREMENT_LINE = /^(REQ-(?:\d+|NEW))(?:[ \t]+|$)(?![ \t])(.*)$/;
const REQUIREMENT_WORD = /^(?:#[^\s#]+|category:\S+|state:\S+)$/;
/* what follows a number, as a title and the words it ends with; the first word is always the title's */
function titleAndWords(rest: string, word: RegExp): { title: string; words: string } {
  const parts = rest.replace(BLANKS, '').split(/([ \t]+)/);
  let end = parts.length;
  while (end > 1 && word.test(parts[end - 1])) {
    end -= 2;
  }
  return { title: parts.slice(0, end).join(''), words: parts.slice(end).join('') };
}
const ASSESSMENT_LINE = /^(?:\[([ xX])\][ \t]+)?(Question|Remark|Warning|Idea)[ \t]+([^\s:]+):[ \t]*(?![ \t])(.*)$/i;
/* a number in square brackets that is no link with a target */
export const REFERENCE = /\[((?:ITEM|REQ)-\d+)\](?!\()/g;

/* the column a run of spaces and tabs ends at: a tab counts as four columns */
export const columnOf = (space: string): number => Array.from(space).reduce((at, c) => at + (c === '\t' ? 4 : 1), 0);

/* a line without the first columns of its indentation, as a description is read */
function outdented(text: string, columns: number): string {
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

function wordsOf(run: string): Word[] {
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

interface Frame {
  column: number;
  entry: Entry | null;
  nested: boolean;
  first: number;
  last: number;
  described: number;
}

/* which lines stand in a fenced block, and the headings outside them */
function outline(lines: readonly Line[]): {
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
      if (fence && fence.startsWith(open[0]) && fence.length >= open.length && line.text.trim() === fence) {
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
        level: heading[1].length,
        text: heading[2].replace(BLANKS, '').replace(CLOSING, '').trim(),
      });
    }
  });
  return { fenced, headings };
}

/* Reads the text of a requirement document. */
export function readBody(text: string): Body {
  const lines = linesOf(text);
  const eol = lines.find(line => line.eol)?.eol ?? '\r\n';
  const body: Body = {
    lines,
    eol,
    readOnly: '',
    mark: null,
    title: '',
    links: new Map(),
    linksAt: -1,
    requirementsAt: -1,
    requirementsEnd: -1,
    assessmentsAt: -1,
    assessmentsEnd: -1,
    entries: [],
    assessments: [],
    findings: [],
  };
  const found = (code: string, severity: Severity, message: string, line: number, entry = ''): void =>
    void body.findings.push({ code, severity, message, line: line + 1, entry });

  const envelope = ENVELOPE_LINE.exec(lines[0]?.text ?? '');
  if (!envelope) {
    body.readOnly = `This file is no requirement document: its first line is not ${ENVELOPE}`;
    found('std.unparseable', 'error', body.readOnly, 0);
    return body;
  }
  if (envelope[3] !== ORIGIN) {
    body.readOnly = `This file names the designer ${envelope[3]}, not ${ORIGIN}.`;
    found('std.unparseable', 'error', body.readOnly, 0);
    return body;
  }
  if (Number(envelope[1]) > DED[0] || (Number(envelope[1]) === DED[0] && Number(envelope[2]) > DED[1])) {
    body.readOnly = `This file is written in DED ${envelope[1]}.${envelope[2]}, which is later than this designer reads; it is shown and not changed.`;
  }

  const mark = MARK_LINE.exec(lines[1]?.text ?? '');
  if (mark) {
    body.mark = { line: 1, lastItem: mark[1] ?? '', lastRequirement: mark[2] ?? '' };
  }

  const { fenced, headings } = outline(lines);
  body.title = headings.find(heading => heading.level === 1)?.text ?? '';
  const sectionOf = (name: string): [number, number] => {
    const at = headings.findIndex(heading => lowerAscii(heading.text) === name);
    if (at < 0) {
      return [-1, -1];
    }
    const next = headings.slice(at + 1).find(heading => heading.level <= headings[at].level);
    return [headings[at].line, next ? next.line : lines.length];
  };
  [body.requirementsAt, body.requirementsEnd] = sectionOf('requirements');
  [body.assessmentsAt, body.assessmentsEnd] = sectionOf('assessments');
  const proseEnd = body.requirementsAt < 0 ? lines.length : body.requirementsAt;
  for (let at = 1; at < proseEnd && body.linksAt < 0; at++) {
    const links = fenced[at] ? null : LINKS_LINE.exec(lines[at].text);
    if (!links) {
      continue;
    }
    body.linksAt = at;
    for (const pair of links[1].trim().split(/\s+/).filter(Boolean)) {
      const [number, id] = pair.split('=');
      body.links.set(number, id);
    }
  }

  /* the bullets under Requirements */
  const frames: Frame[] = [];
  const all: Frame[] = [];
  const touch = (at: number): void => {
    frames.forEach(frame => void (frame.last = at));
  };
  for (let at = body.requirementsAt + 1; at < body.requirementsEnd && body.requirementsAt >= 0; at++) {
    const line = lines[at].text;
    if (line.trim() === '') {
      continue;
    }
    const bullet = fenced[at] ? null : BULLET.exec(line);
    const column = columnOf(present(/^[ \t]*/.exec(line), '/^[ \\t]*/.exec(line)')[0]);
    while (frames.length && frames[frames.length - 1].column >= column) {
      frames.pop();
    }
    const top = frames[frames.length - 1];
    if (!bullet) {
      if (!top) {
        continue;
      }
      if (top.entry && !top.nested) {
        top.described = at;
      }
      touch(at);
      continue;
    }
    if (top) {
      top.nested = true;
    }
    const frame: Frame = { column, entry: null, nested: false, first: at, last: at, described: at };
    touch(at);
    frames.push(frame);
    /* what is nested in a bullet that is not read is kept with it, and not read either */
    if (top && !top.entry) {
      continue;
    }
    const item = ITEM_LINE.exec(bullet[4]);
    const requirement = item ? null : REQUIREMENT_LINE.exec(bullet[4]);
    const read = item ?? requirement;
    if (!read) {
      found(
        'std.unreadableEntry',
        'error',
        'This bullet is neither an item (ITEM-) nor a requirement (REQ-) with a title; it is kept as it is.',
        at,
      );
      continue;
    }
    if (top?.entry && !top.entry.item) {
      found(
        'std.containment',
        'error',
        `This bullet is nested in the requirement ${top.entry.number}, which holds nothing; it is kept as it is.`,
        at,
      );
      continue;
    }
    const said = titleAndWords(read[2], item ? ITEM_WORD : REQUIREMENT_WORD);
    const words = wordsOf(said.words);
    const entry: Entry = {
      item: !!item,
      number: read[1],
      placeholder: read[1].endsWith('-NEW'),
      id: '',
      title: said.title,
      words,
      tags: words.filter(word => word.kind === 'tag').map(word => word.name),
      category: words.find(word => word.kind === 'category')?.name,
      state: words.find(word => word.kind === 'state')?.name,
      description: '',
      line: at,
      indent: bullet[1],
      column,
      marker: bullet[2],
      gap: bullet[3],
      textColumn: column + 1 + columnOf(bullet[3]),
      ownEnd: at + 1,
      end: at + 1,
      parent: top?.entry ?? null,
    };
    frame.entry = entry;
    all.push(frame);
    body.entries.push(entry);
  }
  const seen = new Set<string>();
  for (const frame of all) {
    const entry = present(frame.entry, 'frame.entry');
    entry.end = frame.last + 1;
    entry.ownEnd = frame.described + 1;
    entry.description = lines
      .slice(entry.line + 1, entry.ownEnd)
      .map(line => outdented(line.text, entry.textColumn).trimEnd())
      .join('\n');
    const usable = !entry.placeholder && !seen.has(entry.number);
    entry.id = usable ? entry.number : `line/${entry.line + 1}`;
    if (usable) {
      seen.add(entry.number);
    }
  }
  /* the number a placeholder gets with the next change, counted on from the last one of its kind */
  const last = { item: countOf(body.mark?.lastItem), requirement: countOf(body.mark?.lastRequirement) };
  for (const entry of body.entries) {
    const kind = entry.item ? 'item' : 'requirement';
    last[kind] = Math.max(last[kind], countOf(entry.number));
  }
  for (const entry of body.entries) {
    if (entry.placeholder) {
      const next = ++last[entry.item ? 'item' : 'requirement'];
      found(
        'std.missingId',
        'warning',
        `${numberOf(entry.item, next)} is numbered when the document is next changed: the file holds ${entry.number}.`,
        entry.line,
        entry.id,
      );
    } else if (entry.id !== entry.number) {
      found(
        'std.duplicateId',
        'warning',
        `Another entry already has the id '${entry.number}'; this one is addressed by its place.`,
        entry.line,
        entry.id,
      );
    }
    if (!entry.item && !entry.parent) {
      found(
        'std.containment',
        'error',
        `${entry.number} stands in no item: a requirement stands in an item.`,
        entry.line,
        entry.id,
      );
    }
    if (entry.title === '') {
      found('std.required', 'error', `${entry.number} has no title.`, entry.line, entry.id);
    }
    for (const reference of entry.description.matchAll(REFERENCE)) {
      if (!seen.has(reference[1])) {
        found(
          'std.mentions',
          'warning',
          `${reference[1]} names no item or requirement of this document.`,
          entry.line,
          entry.id,
        );
      }
    }
  }

  /* the bullets under Assessments */
  let open: Assessment | null = null;
  let described = -1;
  const close = (): void => {
    if (!open) {
      return;
    }
    open.end = described + 1;
    open.detail = lines
      .slice(open.line + 1, open.end)
      .map(line => outdented(line.text, present(open, 'open').textColumn).trimEnd())
      .join('\n');
    open = null;
  };
  let skipped = -1;
  for (let at = body.assessmentsAt + 1; at < body.assessmentsEnd && body.assessmentsAt >= 0; at++) {
    const line = lines[at].text;
    if (line.trim() === '') {
      continue;
    }
    const column = columnOf(present(/^[ \t]*/.exec(line), '/^[ \\t]*/.exec(line)')[0]);
    if (open && column > open.column) {
      described = at;
      continue;
    }
    if (skipped >= 0 && column > skipped) {
      continue;
    }
    close();
    skipped = -1;
    const bullet = fenced[at] ? null : BULLET.exec(line);
    if (!bullet) {
      continue;
    }
    const read = ASSESSMENT_LINE.exec(bullet[4]);
    if (!read) {
      skipped = column;
      found(
        'std.unreadableEntry',
        'error',
        'This bullet is no assessment: a kind (Question, Remark, Warning or Idea), the number it is about, a colon and its text. It is kept as it is.',
        at,
      );
      continue;
    }
    open = {
      id: `assessment/${body.assessments.length}`,
      kind: present(
        ASSESSMENT_KINDS.find(kind => sameName(kind, read[2])),
        'ASSESSMENT_KINDS.find(kind => sameName(kind, read[2]))',
      ),
      about: read[3],
      text: read[4].replace(BLANKS, ''),
      detail: '',
      resolved: read[1] === 'x' || read[1] === 'X',
      box: read[1] ?? null,
      line: at,
      indent: bullet[1],
      column,
      marker: bullet[2],
      gap: bullet[3],
      textColumn: column + 1 + columnOf(bullet[3]),
      end: at + 1,
    };
    described = at;
    body.assessments.push(open);
  }
  close();
  for (const assessment of body.assessments) {
    if (!seen.has(assessment.about)) {
      found(
        'std.mentions',
        'warning',
        `${assessment.about} names no item or requirement of this document.`,
        assessment.line,
      );
    }
    for (const reference of `${assessment.text}\n${assessment.detail}`.matchAll(REFERENCE)) {
      if (!seen.has(reference[1])) {
        found(
          'std.mentions',
          'warning',
          `${reference[1]} names no item or requirement of this document.`,
          assessment.line,
        );
      }
    }
  }
  body.findings.sort((a, b) => a.line - b.line);
  return body;
}

/* the entries nested directly in an entry, or at the top (null), in the order of the file */
export const childrenOf = (body: Body, parent: Entry | null): Entry[] =>
  body.entries.filter(entry => entry.parent === parent);

/* whether an entry stands in another, at any depth */
export function within(entry: Entry | null, holder: Entry): boolean {
  for (let at = entry; at; at = at.parent) {
    if (at === holder) {
      return true;
    }
  }
  return false;
}

/* The text with an entry known to Plicea's links by an id, or by none where the id is empty: the line of links is
   written under the mark line, and taken away once it names no entry. Entries the file no longer has are dropped. */
export function withLink(text: string, number: string, id: string): string {
  const body = readBody(text);
  const links = new Map(body.links);
  if (id) {
    links.set(number, id);
  } else {
    links.delete(number);
  }
  const numbers = new Set(body.entries.filter(entry => entry.id === entry.number).map(entry => entry.number));
  const pairs = [...links].filter(([one]) => numbers.has(one)).map(([one, its]) => `${one}=${its}`);
  const lines = [...body.lines];
  const line = `<!-- links: ${pairs.join(' ')} -->`;
  if (body.linksAt >= 0) {
    if (pairs.length) {
      lines[body.linksAt] = { ...lines[body.linksAt], text: line };
    } else {
      lines.splice(body.linksAt, 1);
    }
  } else if (pairs.length) {
    const at = body.mark ? body.mark.line + 1 : 1;
    lines.splice(at, 0, { text: line, eol: lines[0]?.eol || body.eol });
  }
  return textOf(lines);
}
