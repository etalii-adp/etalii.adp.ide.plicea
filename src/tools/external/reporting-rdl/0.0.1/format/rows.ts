/* The rows a report shows: those of a data set with the fields that are worked out from the others, what its filters
   leave, and the rows of a scope gathered into groups and put in order. */
import {
  attributeOf,
  childOf,
  childrenOf,
  compared,
  formatted,
  isTrue,
  keyOf,
  rowsOf,
  saidAt,
  valueOf,
  type DataSet,
  type Report,
  type Row,
  type Value,
} from '../../../../libraries/library-report/0.0.1/public';
import { readXml, textOf, type XmlElement } from '../../../../libraries/library-xml/0.0.1/public';
import { comesTo } from './evaluate';
import type { Known, Where } from './functions';
import type { Member } from './members';

const NOTHING_AROUND: ReadonlyMap<string, readonly Row[]> = new Map();
/** Where an expression is worked out that is of a report as a whole. */
export const everywhere = (report: Known): Where => ({ rows: [], scopes: NOTHING_AROUND, report });
/** Where one is worked out for each of some rows. */
export const eachOf = (rows: readonly Row[], where: Where): Where[] =>
  rows.map((row, at) => ({ ...where, rows: [row], row, region: rows, passed: at + 1 }));

const TESTS: Readonly<Record<string, (value: Value, asked: readonly Value[]) => boolean>> = {
  Equal: (value, [a = null]) => compared(value, a) === 0,
  NotEqual: (value, [a = null]) => compared(value, a) !== 0,
  GreaterThan: (value, [a = null]) => compared(value, a) > 0,
  GreaterThanOrEqual: (value, [a = null]) => compared(value, a) >= 0,
  LessThan: (value, [a = null]) => compared(value, a) < 0,
  LessThanOrEqual: (value, [a = null]) => compared(value, a) <= 0,
  In: (value, asked) => asked.some(one => compared(value, one) === 0),
  Between: (value, [a = null, b = null]) => compared(value, a) >= 0 && compared(value, b) <= 0,
};
/** The rows some filters leave. */
export function filtered(rows: readonly Row[], filters: XmlElement | undefined, where: Where): readonly Row[] {
  return childrenOf(filters, 'Filter').reduce((left, filter) => {
    const operator = saidAt(filter, 'Operator') ?? 'Equal';
    const asked = childrenOf(childOf(filter, 'FilterValues'), 'FilterValue').map(one => textOf(one).trim());
    const values = asked.map(one => comesTo(one, { ...where, rows: left }));
    const valueIn = (at: Where): Value => comesTo(saidAt(filter, 'FilterExpression'), at);
    if (/^(?:Top|Bottom)(?:N|Percent)$/.test(operator)) {
      const count = Number(values[0] ?? 0) * (operator.endsWith('Percent') ? left.length / 100 : 1);
      const sorted = eachOf(left, where)
        .map(at => ({ row: at.row, value: valueIn(at) }))
        .sort((a, b) => compared(a.value, b.value) * (operator.startsWith('Top') ? -1 : 1));
      const kept = new Set(sorted.slice(0, Math.ceil(count)).map(one => one.row));
      return left.filter(row => kept.has(row));
    }
    const test = TESTS[operator];
    /* a text of a number is that number, as a report server compares them */
    return test
      ? eachOf(left, where).flatMap(at => {
          const value = valueIn(at);
          const like = values.map(one =>
            typeof one === 'string' && typeof value !== 'string'
              ? valueOf(one, value instanceof Date ? 'date' : typeof value === 'boolean' ? 'boolean' : 'number')
              : one,
          );
          return test(value, like) && at.row ? [at.row] : [];
        })
      : left;
  }, rows);
}

/** What holds for a whole report: the rows of its data sets, its parameters and what its pages are. */
export function knownOf(report: Report, globals: ReadonlyMap<string, Value>): Known {
  const held = new Map<string, readonly Row[] | undefined>();
  const parameters = new Map<string, Value>();
  const { root } = readXml(report.text);
  const known: Known = {
    rowsOf: name => {
      if (!held.has(name)) {
        held.set(name, []);
        const set = report.data.find(one => one.name === name);
        held.set(name, set && rowsIn(set));
      }
      return held.get(name);
    },
    parameters,
    globals: new Map<string, Value>([
      ['executiontime', new Date(Math.floor(Date.now() / 60_000) * 60_000)],
      ['reportname', report.title || 'Report'],
      ['language', 'en-US'],
      ['userid', ''],
      ['overallpagenumber', globals.get('pagenumber') ?? 1],
      ['overalltotalpages', globals.get('totalpages') ?? 1],
      ...globals,
    ]),
    fields: new Set(report.data.flatMap(one => one.fields.map(field => field.name))),
  };
  const rowsIn = (set: DataSet): readonly Row[] => {
    const element = childrenOf(childOf(root, 'DataSets'), 'DataSet').find(one => attributeOf(one, 'Name') === set.name);
    const where = everywhere(known);
    let rows: readonly Row[] = set.sheet ? rowsOf(set.sheet) : [];
    for (const name of set.reckoned ?? []) {
      const field = childrenOf(childOf(element, 'Fields'), 'Field').find(one => attributeOf(one, 'Name') === name);
      const value = saidAt(field, 'Value');
      rows = eachOf(rows, where).map(at => ({ ...at.row, [name]: comesTo(value, at) }));
    }
    return filtered(rows, childOf(element, 'Filters'), where);
  };
  for (const one of report.parameters) {
    const value = comesTo(one.value, everywhere(known));
    parameters.set(one.name, typeof value === 'string' && value !== '' ? valueOf(value, one.type) : value);
  }
  return known;
}

/** Some rows in the order asked. */
export function sorted(rows: readonly Row[], sorts: Member['sorts'], where: Where): readonly Row[] {
  if (!sorts.length) {
    return rows;
  }
  return eachOf(rows, where)
    .map(at => ({ row: at.row, by: sorts.map(sort => comesTo(sort.value, at)) }))
    .sort((a, b) =>
      sorts.reduce((so, sort, at) => so || compared(a.by[at] ?? null, b.by[at] ?? null) * (sort.down ? -1 : 1), 0),
    )
    .flatMap(one => (one.row ? [one.row] : []));
}
/** The groups some rows are gathered in, each where it is worked out, in the order asked or that of their first rows. */
export function gathered(member: Member, where: Where): Where[] {
  const group = member.group;
  if (!group) {
    return [where];
  }
  const rows = filtered(where.rows, group.filters, where);
  const around = (rows: readonly Row[], row?: Row): Where => ({
    ...where,
    rows,
    scopes: group.name ? new Map([...where.scopes, [group.name, rows]]) : where.scopes,
    ...(row ? { row } : {}),
  });
  if (!group.by.length) {
    return sorted(rows, member.sorts, where).map(row => around([row], row));
  }
  const groups = new Map<string, Row[]>();
  for (const at of eachOf(rows, where)) {
    const key = group.by.map(one => keyOf(comesTo(one, at))).join('\u0000');
    const own = groups.get(key);
    if (own) {
      own.push(...at.rows);
    } else {
      groups.set(key, [...at.rows]);
    }
  }
  const found = [...groups.values()].map(own => around(own));
  if (member.sorts.length) {
    const by = new Map(found.map(one => [one, member.sorts.map(sort => comesTo(sort.value, one))]));
    found.sort((a, b) =>
      member.sorts.reduce(
        (so, sort, at) => so || compared(by.get(a)?.[at] ?? null, by.get(b)?.[at] ?? null) * (sort.down ? -1 : 1),
        0,
      ),
    );
  }
  return found.map((one, at) => {
    const before = found[at - 1];
    return { ...one, ...(before ? { before: before.rows } : {}) };
  });
}
/** Whether something is hidden where it is worked out. */
export const isHidden = (said: string | undefined, where: Where): boolean => !!said && isTrue(comesTo(said, where));
/** A text as it is shown: what it comes to, in its format. */
export const shownAs = (said: string | undefined, where: Where, format: string | undefined): string => {
  const value = comesTo(said, where);
  const pattern = format && comesTo(format, where);
  return formatted(value, typeof pattern === 'string' ? pattern : '');
};
