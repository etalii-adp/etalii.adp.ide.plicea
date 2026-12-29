/* How a calendar is shared by a collaboration (spec 102): each entry an object of its own, known by its id, so that two
   people who change two fields of one entry both keep what they changed, and each key of the header one too. */
import type { DocumentPart, Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { CalendarDocument, CalendarEntry } from '../../document';
import { emptyCalendar, ID } from '../../disk/file';
import { form as file } from '../../disk/disk';

const isText = (value: unknown): value is string => typeof value === 'string';
const orNone = (value: unknown, test: (value: unknown) => boolean): boolean => value === undefined || test(value);
const isTexts = (value: unknown): boolean => Array.isArray(value) && value.every(isText);
const isPlain = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isEntry = (value: unknown): value is CalendarEntry =>
  isPlain(value) &&
  isText(value.id) &&
  ID.test(value.id) &&
  [value.title, value.start, value.end].every(isText) &&
  [value.repeats, value.colour, value.icon, value.link, value.text].every(one => orNone(one, isText)) &&
  [value.skips, value.tags].every(one => orNone(one, isTexts)) &&
  orNone(value.extra, extra => isPlain(extra) && Object.values(extra).every(isText));

export const isCalendar = (value: unknown): value is CalendarDocument =>
  isPlain(value) &&
  isPlain(value.header) &&
  isText(value.intro) &&
  Array.isArray(value.entries) &&
  value.entries.every(isEntry);

export const partsOf = ({ header, intro, entries }: CalendarDocument): DocumentPart[] => [
  ...Object.entries(header).map(([key, value]) => ({ list: 'header', key, value })),
  ...(intro ? [{ list: 'intro', key: 'text', value: intro }] : []),
  ...entries.map(value => ({ list: 'entries', key: value.id, value })),
];
/** A calendar from the parts it is shared in. */
export function docOf(parts: readonly DocumentPart[]): CalendarDocument {
  const of = (list: string): DocumentPart[] => parts.filter(part => part.list === list);
  const intro = of('intro')[0]?.value;
  return {
    header: Object.fromEntries(of('header').map(part => [part.key, part.value])),
    intro: isText(intro) ? intro : '',
    entries: of('entries').flatMap(part => (isEntry(part.value) ? [part.value] : [])),
  };
}

export const form: Sharing = kit =>
  kit.partsForm<CalendarDocument>({
    kind: 'knowledge-calendar',
    fileKind: 'adp/knowledge-calendar@0.0.1',
    called: 'calendar',
    isDocument: isCalendar,
    empty: emptyCalendar,
    partsOf,
    docOf,
    text: file.text,
  });
