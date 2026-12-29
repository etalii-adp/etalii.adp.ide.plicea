/* What the calls of SNMP devices answer, in words for the agent: the objects by the names the document knows them by, and
   the devices by theirs. */
import type { Held, MibObject, SnmpDocument } from '../../document';
import type { Applied, Change, Compared } from '../../format/changes';
import { calledAs, columnsOf, mibOf, tableOf, type Mib } from '../../format/mib';
import { after, isUnder } from '../../format/oid';
import { said, type Value } from '../../format/values';
import type { Reading } from './reading';
import { nth } from '../../../../../../core/platform/present';

/** The names a document knows things by. */
export interface Names {
  readonly mib: Mib;
  readonly device: (id: string) => string;
}
export const namesIn = (doc: SnmpDocument): Names => ({
  mib: mibOf(doc),
  device: id => doc.devices.find(one => one.id === id)?.name ?? id,
});
const valued = ({ mib }: Names, oid: string, value: Value | undefined): string =>
  value ? said(value, mib.of(oid)) : 'not known';

const MOST_LINES = 400;
/** What was read: a table as its rows, and everything else a value to a line. */
export function readingSaid(reading: Reading, names: Names): string {
  const { mib } = names;
  const table = reading.values.length > 1 ? tableOf(mib, mib.of(nth(reading.values, 0).oid)) : undefined;
  const lines =
    table && reading.values.every(one => isUnder(one.oid, table.oid))
      ? rowsSaid(mib, table, reading.values)
      : reading.values.map(one => `${calledAs(mib, one.oid)} = ${valued(names, one.oid, one)}`);
  const more = lines.length - MOST_LINES;
  return [
    `${names.device(reading.device)} answered ${reading.values.length} value${reading.values.length === 1 ? '' : 's'} in ${reading.took} ms${reading.cut ? ', and has more' : ''}.`,
    ...lines.slice(0, MOST_LINES),
    ...(more > 0 ? [`(${more} more lines are left out: read a part of it)`] : []),
  ].join('\n');
}
function rowsSaid(mib: Mib, table: MibObject, values: readonly Held[]): string[] {
  const columns = columnsOf(mib, table).filter(column => values.some(one => isUnder(one.oid, column.oid)));
  const rows = new Map<string, Map<string, string>>();
  for (const one of values) {
    const column = columns.find(each => isUnder(one.oid, each.oid));
    if (column) {
      const index = after(one.oid, column.oid);
      const row = rows.get(index) ?? new Map<string, string>();
      row.set(column.name, said(one, column).replaceAll('|', '/').replaceAll('\n', ' '));
      rows.set(index, row);
    }
  }
  return [
    `| row | ${columns.map(one => one.name).join(' | ')} |`,
    ...[...rows].map(([index, row]) => `| ${index} | ${columns.map(one => row.get(one.name) ?? '').join(' | ')} |`),
  ];
}
/** How the settings stand. */
export function comparedSaid(rows: readonly Compared[], names: Names): string {
  if (!rows.length) {
    return 'The document has no settings for it.';
  }
  return rows
    .map(one => {
      const now = valued(names, one.oid, one.now);
      const wanted = valued(names, one.oid, one.wanted);
      const how =
        one.standing === 'same'
          ? `is ${now}, as the document wants it`
          : one.standing === 'differs'
            ? `is ${now} and should be ${wanted}`
            : one.standing === 'left'
              ? `is still ${now}, as a setting made it that is no longer in the document; apply puts back ${wanted}`
              : `is not known: ${one.why ?? 'the device did not answer'}`;
      return `- ${one.called} of ${names.device(one.device)} ${how}`;
    })
    .join('\n');
}
/** What came of changing devices. */
export const appliedSaid = (rows: readonly Applied[], names: Names): string =>
  rows.length
    ? rows
        .map(one => {
          const now = valued(names, one.oid, one.after);
          return one.ok
            ? `- ${one.called} of ${names.device(one.device)} is ${now}; it was ${valued(names, one.oid, one.before)}`
            : `- ${one.called} of ${names.device(one.device)} was not changed: ${one.why ?? 'it is not known why'}. It is ${now}`;
        })
        .join('\n')
    : 'The devices are as the document wants them already: nothing was changed.';
/** What was changed, the last change first. */
export const changesSaid = (changes: readonly Change[], names: Names): string =>
  changes.length
    ? changes
        .map(
          one =>
            `- ${one.when}: ${calledAs(names.mib, one.oid)} of ${names.device(one.device)} from ${valued(names, one.oid, one.before)} to ${valued(names, one.oid, one.after)}, ${one.state === 'made' ? 'made' : 'taken back'} (id ${one.id})`,
        )
        .join('\n')
    : 'Nothing was changed on a device from here.';
