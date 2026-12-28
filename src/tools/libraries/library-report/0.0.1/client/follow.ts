/* Where the items of a report went when somebody else changed it. An item is called by its name or its id, and by its
   place where its file gives it none, and is known again then by what it is and where it lies in its section, its table
   or its rectangle. A column of a table and a series of a chart have no name of their own in any format, and are known
   by what they hold. */
import { type FilePart, type Followed, type Named, followParts } from '../../../../../core/client/portal/tool/kit';
import type { ReportFormat } from '../format/format';
import type { ChartSaid, TableSaid } from '../format/report';
import { type ReportBox, SECTION } from './properties';
import { readOf } from './scene';

/* an id no program gives another item, as JasperReports writes it */
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export const followItems = (format: ReportFormat): Followed<ReportBox> =>
  followParts<ReportBox>(({ text }): FilePart[] => {
    const { sections, items } = readOf(format, text);
    return [
      ...sections.map(({ key }) => ({ element: SECTION + key, id: SECTION + key, fixed: true, says: key })),
      ...[...items.values()].map(({ key, name: _name, line: _line, within, section, ...held }) => ({
        element: key,
        within: within ?? SECTION + section,
        /* what is called by its place has an @ in its key, which no name and no id has */
        id: key.includes('@') ? undefined : key,
        fixed: UUID.test(key),
        says: JSON.stringify(held),
      })),
    ];
  });

/** What is remembered of one item, by where that is now; nothing where it is gone. */
export function movedKey<W extends { readonly key: string }>(was: W | null, at: Named['at']): W | null {
  const key = was && at(was.key);
  return was && key != null ? { ...was, key } : null;
}

/** A list with one of its entries changed, the one that was at a place of the list as it was drawn: at its place where
    that holds the same, else where one does, else at its place where none came or went. Nothing changes where it is
    gone. */
export function inList<E>(
  drawn: readonly E[],
  now: readonly E[],
  place: number,
  by: (all: E[], at: number) => readonly E[],
): readonly E[] {
  const says = JSON.stringify(drawn[place]);
  const known = now.map(one => JSON.stringify(one));
  const found =
    known[place] === says
      ? place
      : known.includes(says)
        ? known.indexOf(says)
        : drawn.length === now.length
          ? place
          : -1;
  return found < 0 ? now : by([...now], found);
}
/** Changes a table by what it holds now. */
export function tableNow(
  format: ReportFormat,
  text: string,
  key: string,
  by: (table: TableSaid) => Partial<TableSaid>,
): string {
  const table = format.read(text).items.get(key)?.table;
  return table ? format.write.table(text, key, by(table)) : text;
}
/** Changes a chart by what it holds now. */
export function chartNow(
  format: ReportFormat,
  text: string,
  key: string,
  by: (chart: ChartSaid) => Partial<ChartSaid>,
): string {
  const chart = format.read(text).items.get(key)?.chart;
  return chart ? format.write.chart(text, key, by(chart)) : text;
}
