/* The file of a calendar: Markdown with a header. The header is YAML between two lines of ---, as Markdown files have
   it; after it comes any text, and then every entry under a heading of the second level, which is its title:

     ## Site visit

     - id: 2f0k...
     - start: 2027-01-04 09:00
     - end: 2027-01-04 10:30
     - repeats: weekly on Monday

     What it is about, in Markdown.

   The fields are the list right under the heading. A field the tool does not know is kept. A line of a description
   that starts with ## itself is written with a backslash before it, as Markdown escapes it. What a person wrote by hand
   stays as they wrote it for as long as the entry is not changed: an entry that is the same as in the text the file had
   is written with the lines it had there. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { shortGuidOf } from '../../../../../core/platform/ids';
import { nonEmpty } from '../../../../../core/platform/present';
import type { CalendarDocument, CalendarEntry } from '../document';
import { DAY, dayText, momentText, readDay, readMoment } from './days';

export const emptyCalendar = (): CalendarDocument => ({ header: { title: 'Calendar' }, intro: '', entries: [] });

const yaml = yamlForm<Record<string, unknown>>({ identified: false, empty: () => ({}) });
const HEADING = /^##(?:\s(.*))?$/;
const ESCAPED = /^\\+##(?:\s|$)/;
const TO_ESCAPE = /^\\*##(?:\s|$)/;
const FIELD = /^[-*] ([A-Za-z][\w-]*):(?:\s(.*))?$/;
/* an id a part of the page is called by, which holds no space (src/core/client/portal/tool/kit) */
export const ID = /^\S{1,60}$/;

const escaped = (text: string): string =>
  text
    .split('\n')
    .map(line => (TO_ESCAPE.test(line) ? `\\${line}` : line))
    .join('\n');
const unescaped = (lines: readonly string[]): string =>
  lines
    .map(line => (ESCAPED.test(line) ? line.slice(1) : line))
    .join('\n')
    .replace(/^(?:[ \t]*\n)+/, '')
    .trimEnd();

/* ---- reading ------------------------------------------------------------------------------------------------- */

const listOf = (text: string): string[] =>
  text
    .split(',')
    .map(one => one.trim())
    .filter(Boolean);
/* a moment as the tool writes it, where it is one; what is none stays as it was written, and is found (findings.ts) */
function momentIn(text: string): string {
  const read = readMoment(text);
  if (!read) {
    return text.trim();
  }
  return read.minute === undefined ? dayText(read.day) : momentText(read.day * DAY + read.minute);
}
/** The end of an entry that names none: the day it starts on, or an hour after it starts. */
export function endAfter(start: string): string {
  const read = readMoment(start);
  return read?.minute === undefined ? start : momentText(read.day * DAY + read.minute + 60);
}

/* takes a field of the file into an entry, however its name is capitalized */
function take(entry: CalendarEntry, name: string, value: string): void {
  const key = name.toLowerCase();
  switch (key) {
    case 'id':
    case 'start':
    case 'end':
      entry[key] = key === 'id' ? value : momentIn(value);
      return;
    case 'repeats':
    case 'icon':
    case 'link':
      entry[key] = value;
      return;
    /* 'colour' is how a file of before 2027 spells it */
    case 'color':
    case 'colour':
      entry.color = value;
      return;
    case 'tags':
      entry.tags = [...new Set(listOf(value).map(tag => tag.replace(/^#/, '')))].filter(Boolean);
      return;
    case 'skips':
      entry.skips = listOf(value);
      return;
    default:
      entry.extra = { ...entry.extra, [name]: value };
  }
}

interface Section {
  readonly entry: CalendarEntry;
  /* the lines of the file it was read from */
  readonly raw: string;
}
function sectionOf(lines: readonly string[]): Section {
  const entry: CalendarEntry = {
    id: '',
    title: HEADING.exec(lines[0] ?? '')?.[1]?.trim() ?? '',
    start: '',
    end: '',
  };
  let at = 1;
  while (at < lines.length && !lines[at]?.trim()) {
    at++;
  }
  for (; at < lines.length; at++) {
    const field = FIELD.exec(lines[at]?.trimEnd() ?? '');
    if (!field) {
      break;
    }
    const value = field[2]?.trim() ?? '';
    if (value) {
      take(entry, field[1] ?? '', value);
    }
  }
  entry.end = nonEmpty(entry.end) ?? endAfter(entry.start);
  const text = unescaped(lines.slice(at));
  if (text) {
    entry.text = text;
  }
  return { entry, raw: lines.join('\n').trimEnd() };
}

interface Parts {
  readonly header: Record<string, unknown>;
  readonly rawHeader: string;
  readonly intro: string;
  readonly sections: readonly Section[];
}
function partsIn(source: string): Parts {
  const lines = source
    .replace(/^\uFEFF/, '')
    .replaceAll('\r\n', '\n')
    .split('\n');
  let body = 0;
  let rawHeader = '';
  if (lines[0]?.trimEnd() === '---') {
    const end = lines.findIndex((line, at) => at > 0 && /^(?:---|\.\.\.)\s*$/.test(line));
    if (end < 0) {
      throw new Error('Its header starts with --- and does not end: a line of --- ends it.');
    }
    rawHeader = lines.slice(1, end).join('\n');
    body = end + 1;
  }
  const starts = lines.flatMap((line, at) => (at >= body && HEADING.test(line.trimEnd()) ? [at] : []));
  const held = rawHeader.split('\n').some(line => line.trim() && !line.trim().startsWith('#'));
  return {
    header: held ? headerIn(rawHeader) : {},
    rawHeader,
    intro: unescaped(lines.slice(body, starts[0] ?? lines.length)),
    sections: identified(starts.map((from, at) => sectionOf(lines.slice(from, starts[at + 1] ?? lines.length)))),
  };
}
function headerIn(source: string): Record<string, unknown> {
  try {
    return yaml.text.read(`${source}\n`) as Record<string, unknown>;
  } catch (error) {
    throw new Error(`Its header cannot be read. ${error instanceof Error ? error.message : String(error)}`, {
      cause: error,
    });
  }
}
/* An entry without an id, as one a person typed, and one that has the id of an entry before it, as one a person copied,
   gets an id made of what it is, so that it is the same each time the file is read until the file holds it. */
function identified(sections: readonly Section[]): readonly Section[] {
  const taken = new Set<string>();
  for (const { entry } of sections) {
    if (!ID.test(entry.id) || taken.has(entry.id)) {
      const name = `calendar/${entry.id}/${entry.title}/${entry.start}`;
      let id = shortGuidOf(name);
      for (let again = 2; taken.has(id); again++) {
        id = shortGuidOf(`${name}/${again}`);
      }
      entry.id = id;
    }
    taken.add(entry.id);
  }
  return sections;
}

/** The calendar the text of a file holds. */
export function readCalendar(source: string): CalendarDocument {
  if (!source.trim()) {
    return emptyCalendar();
  }
  const { header, intro, sections } = partsIn(source);
  return { header, intro, entries: sections.map(section => section.entry) };
}

/* ---- writing ------------------------------------------------------------------------------------------------- */

const line = (text: string): string =>
  text
    .split('\n')
    .map(part => part.trim())
    .filter(Boolean)
    .join(' ');

/* the lines of an entry */
function sectionText(entry: CalendarEntry): string {
  const { id, title, start, end, repeats, skips, color, icon, tags, link, text, extra } = entry;
  const fields: ReadonlyArray<readonly [string, string | undefined]> = [
    ['id', id],
    ['start', start],
    ['end', end],
    ['repeats', repeats],
    ['skips', skips?.join(', ')],
    ['color', color],
    ['icon', icon],
    ['tags', tags?.join(', ')],
    ['link', link],
    ...Object.entries(extra ?? {}),
  ];
  const kept = fields.flatMap(([key, value]) => (value ? [`- ${key}: ${line(value)}`] : []));
  return [`## ${line(title)}`.trimEnd(), '', ...kept, ...(text ? ['', escaped(text.trimEnd())] : [])].join('\n');
}

const sorted = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(sorted)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.entries(value)
            .filter(([, held]) => held !== undefined)
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([key, held]) => [key, sorted(held)]),
        )
      : value;
const same = (one: unknown, other: unknown): boolean => JSON.stringify(sorted(one)) === JSON.stringify(sorted(other));

function partsBefore(was: string | undefined): Parts | undefined {
  try {
    return was?.trim() ? partsIn(was) : undefined;
  } catch {
    /* what cannot be read has nothing to keep */
    return undefined;
  }
}

/** The text of a file from a calendar; was is the text it had. */
export function writeCalendar(doc: CalendarDocument, was?: string): string {
  const before = partsBefore(was);
  const header =
    before && same(before.header, doc.header)
      ? before.rawHeader
      : Object.keys(doc.header).length
        ? yaml.text.write(doc.header).trimEnd()
        : '';
  const raw = new Map(before?.sections.map(section => [section.entry.id, section] as const));
  const sections = doc.entries.map(entry => {
    const had = raw.get(entry.id);
    /* one whose id is not in its lines yet is written anew, so that the file holds its id from then on */
    return had && same(had.entry, entry) && had.raw.includes(entry.id) ? had.raw : sectionText(entry);
  });
  const parts = [`---\n${header ? `${header}\n` : ''}---`, escaped(doc.intro.trimEnd()), ...sections];
  const text = `${parts.filter(Boolean).join('\n\n')}\n`;
  return was?.includes('\r\n') ? text.replaceAll('\n', '\r\n') : text;
}

/** The days an entry skips that are days. */
export const skippedDays = (entry: { readonly skips?: readonly string[] | undefined }): Set<number> =>
  new Set((entry.skips ?? []).flatMap(text => readDay(text) ?? []));
