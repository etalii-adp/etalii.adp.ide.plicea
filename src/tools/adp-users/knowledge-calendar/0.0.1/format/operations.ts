/* What a person and the agent do to a calendar. Each operation changes the document it is given and answers the id of
   the entry it was about, or nothing where there is none. */
import { newShortGuidBeside } from '../../../../../core/platform/ids';
import type { CalendarDocument, CalendarEntry } from '../document';
import { DAY, dayText, weekdayOf, writtenSpan } from '../disk/days';
import { nthOf, readRule, ruleText, shiftedRule } from './repeats';
import { type Entry, type Span, spanOf } from './occurrences';

export const entryOf = (doc: CalendarDocument, id: string): CalendarEntry | undefined =>
  doc.entries.find(entry => entry.id === id);

/** Adds an entry at a time, with what else is given of it. */
export function addEntry(
  doc: CalendarDocument,
  { start, end, entire, title, ...more }: Partial<Omit<CalendarEntry, 'id' | 'start' | 'end'>> & Span,
): string {
  const id = newShortGuidBeside(doc.entries.map(one => one.id));
  doc.entries.push({ id, title: title ?? 'New Entry', ...writtenSpan({ start, end, entire }), ...more });
  return id;
}

/** Puts an entry at another time, with every time it recurs: the weekdays it recurs on and the days it skips go along
    with the day it starts on. */
export function putEntry(doc: CalendarDocument, id: string, to: Span): string {
  const entry = entryOf(doc, id);
  if (!entry) {
    return '';
  }
  const was = spanOf(entry);
  const by = was ? Math.floor(to.start / DAY) - Math.floor(was.start / DAY) : 0;
  Object.assign(entry, writtenSpan(to));
  const rule = by && was && entry.repeats ? readRule(entry.repeats) : undefined;
  if (rule && was) {
    entry.repeats = ruleText(shiftedRule(rule, Math.floor(was.start / DAY), by));
  }
  if (by && entry.skips) {
    entry.skips = entry.skips.map(day => {
      const at = spanOf({ start: day, end: day });
      return at ? dayText(at.start / DAY + by) : day;
    });
  }
  return id;
}
/** Puts every time of an entry as far from where it was as one of them was moved, and makes it as long. */
export function putAll(doc: CalendarDocument, id: string, one: Span, to: Span): string {
  const entry = entryOf(doc, id);
  const was = entry && spanOf(entry);
  if (!was) {
    return '';
  }
  const start = was.start + (to.start - one.start);
  return putEntry(doc, id, { start, end: start + (to.end - to.start), entire: to.entire });
}
/** Leaves one time of an entry that recurs out, by the day it starts on. */
export function skipDay(doc: CalendarDocument, id: string, day: number): string {
  const entry = entryOf(doc, id);
  if (!entry) {
    return '';
  }
  entry.skips = [...new Set([...(entry.skips ?? []), dayText(day)])].sort((a, b) => a.localeCompare(b));
  return id;
}
/** Makes one time of an entry that recurs an entry of its own, at another time. */
export function detach(doc: CalendarDocument, id: string, day: number, to: Span): string {
  const entry = entryOf(doc, id);
  if (!entry) {
    return '';
  }
  skipDay(doc, id, day);
  const { id: _id, repeats: _repeats, skips: _skips, start: _start, end: _end, ...same } = structuredClone(entry);
  return addEntry(doc, { ...same, ...to });
}
/** Takes entries away. */
export function removeEntries(doc: CalendarDocument, ids: readonly string[]): void {
  doc.entries = doc.entries.filter(entry => !ids.includes(entry.id));
}

/* the hour an entry of entire days gets once it has times */
const MORNING = 9 * 60;
/** Makes an entry take entire days, or have times again. */
export function setEntire(doc: CalendarDocument, id: string, entire: boolean): string {
  const entry = entryOf(doc, id);
  const span = entry && spanOf(entry);
  if (!span || span.entire === entire) {
    return id;
  }
  return putEntry(
    doc,
    id,
    entire ? { ...span, entire } : { start: span.start + MORNING, end: span.end - DAY + MORNING + 60, entire },
  );
}

/** What can be set of an entry beside when it is: a text that is empty takes it away. */
export type Said = 'title' | 'repeats' | 'colour' | 'icon' | 'link' | 'text';
/** Sets one of those texts of an entry. */
export function setSaid(doc: CalendarDocument, id: string, field: Said, value: string | undefined): string {
  const entry = entryOf(doc, id);
  if (!entry) {
    return '';
  }
  const text = value?.trim() ?? '';
  if (text || field === 'title') {
    entry[field] = text;
  } else {
    Reflect.deleteProperty(entry, field);
  }
  if (field === 'repeats' && !text) {
    delete entry.skips;
  }
  return id;
}
/** Gives an entry its tags. */
export function setTags(doc: CalendarDocument, id: string, tags: readonly string[]): string {
  const entry = entryOf(doc, id);
  if (!entry) {
    return '';
  }
  /* a comma stands between two tags in the file */
  const held = [
    ...new Set(
      tags
        .flatMap(tag => tag.split(','))
        .map(tag => tag.trim().replace(/^#/, ''))
        .filter(Boolean),
    ),
  ];
  if (held.length) {
    entry.tags = held;
  } else {
    delete entry.tags;
  }
  return id;
}

/** The rules a person picks from for an entry, by the day it starts on. */
export function rulesFor(entry: Entry): ReadonlyArray<readonly [value: string, label: string]> {
  const span = spanOf(entry);
  const day = span ? Math.floor(span.start / DAY) : 0;
  const weekday = weekdayOf(day);
  return [
    ['', 'Does not repeat'],
    ['daily', 'Every day'],
    [ruleText({ unit: 'week', every: 1, weekdays: [0, 1, 2, 3, 4] }), 'Every working day'],
    [ruleText({ unit: 'week', every: 1, weekdays: [weekday] }), 'Every week'],
    ['every 2 weeks', 'Every two weeks'],
    ['monthly', 'Every month, on this date'],
    [ruleText({ unit: 'month', every: 1, nth: nthOf(day) }), 'Every month, on this weekday'],
    ['yearly', 'Every year'],
  ];
}
