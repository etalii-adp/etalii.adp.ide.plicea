/* Writes tables, and adds, places, removes, orders and copies items. */
import {
  type Box,
  type Edited,
  type Find,
  type Markup,
  type NewItem,
  type Ordering,
  type TableSaid,
  attributeOf,
  childOf,
  childrenOf,
  markupOf,
  moved,
} from '../../../../../libraries/library-report/0.0.1/public';
import { bandAt, formIn, holds, named, open, sectionMade, setItem, subOf } from './edit';
import { readJrxml } from '../reading/read-jrxml';
import { elementNamed, itemsOf, textOfCell } from '../reading/read-items';
import { componentOf, kindOf, numberIn } from '../reading/dialect-items';
import { declared, patterned, setLook, timed } from './write-look';
import { columnsOf, textIn } from '../reading/read';
import { anew, dayed, groupFor, periodOf, redone, titled } from './write-chart';
import { cellMarkup, cellsFor, chartMarkup, columnMarkup, groupCell, tableMarkup } from '../markup';
import { floats, imageMarkup, placed, shapeMarkup, textMarkup } from '../markup-items';
import { type XmlElement, applied, readXml } from '../../../../../libraries/library-xml/0.0.1/public';
import { newUuid } from '../../disk/values';
import { membersIn } from '../../../../../../core/platform/fields';

/* Writes what changes of a table. */
export function table(text: string, key: string, change: Partial<TableSaid>): string {
  const report = open(text);
  const now = readJrxml(text).items.get(key)?.table;
  if (!now) {
    throw new Error(`"${key}" is no table of columns: change it in the text of the report.`);
  }
  if (change.summary) {
    throw new Error('A table of JasperReports shows its rows: it has no way to show only its groups.');
  }
  const next: TableSaid = { ...now, ...change };
  const holder: Find = root => {
    const element = elementNamed(root, key);
    return element && componentOf(element);
  };
  if (change.data !== undefined) {
    const name = subOf(report, next.data);
    report.setAttribute(root => childOf(holder(root), 'datasetRun'), 'subDataset', name);
  }
  if (!change.columns && change.group === undefined) {
    return declared(report);
  }
  if (!next.columns.length) {
    throw new Error('A table has at least one column.');
  }
  const form = formIn(report);
  const { leaves = [], data = '' } = columnsOf(report.find(named(key))) ?? {};
  const old = leaves.map(one => ({ element: one, markup: markupOf(report.text, one) }));
  const groupName = next.group
    ? next.group === now.group
      ? undefined
      : groupFor(report, data, next.group)
    : undefined;
  /* the column each was before: the same one, one of the same value, or the one in its place */
  const free = new Set(now.columns.keys());
  const claim = (at: number | undefined): number | undefined => {
    if (at !== undefined && free.has(at)) {
      free.delete(at);
      return at;
    }
    return undefined;
  };
  const find = (test: (one: TableSaid['columns'][number]) => boolean): number | undefined =>
    [...free].find(at => now.columns[at] && test(now.columns[at]));
  const from = next.columns.map(one => claim(find(was => was.value === one.value && was.header === one.header)));
  next.columns.forEach((one, at) => {
    from[at] ??= claim(find(was => was.value === one.value) ?? find(was => !!was.header && was.header === one.header));
  });
  if (next.columns.length === now.columns.length) {
    next.columns.forEach((_, at) => {
      from[at] ??= claim(at);
    });
  }
  const has = (part: string): boolean => leaves.some(one => childOf(one, part));
  const shows = {
    header: has('columnHeader') || next.columns.some(one => one.header),
    total: next.columns.some(one => one.total) || (has('columnFooter') && !change.columns),
  };
  const columns = next.columns.map((one, at): string => {
    const was = from[at];
    /* a new column looks as the last one does */
    const like = was ?? now.columns.length - 1;
    const before = now.columns[like];
    const own = old[like];
    const fresh = cellsFor(form, one, shows);
    const width = Math.max(1, Math.round(one.width));
    const cell = (part: string, words: string, made: string | undefined, formats: boolean): string | undefined => {
      const found = own && childOf(own.element, part);
      const item = textOfCell(found);
      if (!found || !item || (!words && !made)) {
        return made;
      }
      return redone(form, markupOf(text, found), {
        ...(textIn(item) === words ? {} : { text: words }),
        ...(formats && before?.format !== one.format ? { format: one.format ?? null } : {}),
        ...(before?.align === one.align ? {} : { align: one.align ?? null }),
        width,
      });
    };
    const grouped = (): string[] => {
      if (!next.group) {
        return [];
      }
      if (!groupName) {
        const kept = own && was !== undefined ? childrenOf(own.element, 'groupHeader') : [];
        const footers = own && was !== undefined ? childrenOf(own.element, 'groupFooter') : [];
        /* the words of a group stand in its first column, whichever that is now */
        const name = childrenOf(leaves[0], 'groupHeader').map(head => attributeOf(head, 'groupName') ?? '')[0] ?? '';
        return at === 0 && was !== 0
          ? [groupCell(form, name, cellMarkup(form, 'cell', next.group, width, { bold: true }))]
          : at > 0 && was === 0
            ? [groupCell(form, name, cellMarkup(form, 'cell', '', width, {}))]
            : [...kept, ...footers].map(head => markupOf(text, head));
      }
      return [groupCell(form, groupName, cellMarkup(form, 'cell', at ? '' : next.group, width, { bold: true }))];
    };
    return columnMarkup(
      form,
      width,
      ...grouped(),
      shows.header ? cell('columnHeader', one.header, fresh.header, false) : undefined,
      shows.total ? cell('columnFooter', one.total ?? '', fresh.total, true) : undefined,
      cell('detailCell', one.value, fresh.detail, true),
    );
  });
  anew(report, holder, ['column'], columns);
  patterned(report, one => one === key);
  sized(report, key);
  return declared(report);
}
/* a table as wide and as high as its columns and its rows are */
function sized(report: Markup, key: string): void {
  const made = columnsOf(report.find(named(key)));
  const sum = (sizes: readonly number[]): number => sizes.reduce((all, one) => all + one, 0);
  const wide = sum((made?.leaves ?? []).map(one => Number(attributeOf(one, 'width')) || 0));
  const high = sum((made?.rows ?? []).map(one => one.height));
  setItem(report, key, 'width', String(wide));
  setItem(report, key, 'height', String(high));
  const item = itemsOf(report.root).find(one => one.key === key);
  if (item && !item.within) {
    holds(report, item.section, item.box);
  }
}
function widened(report: Markup, key: string, by: number): void {
  const count = columnsOf(report.find(named(key)))?.leaves.length ?? 0;
  for (let at = 0; at < count; at++) {
    const find: Find = root => columnsOf(elementNamed(root, key) ?? root)?.leaves[at];
    const before = Number(attributeOf(report.find(find), 'width')) || 0;
    const width = Math.max(4, Math.round(before * by));
    report.setAttribute(find, 'width', String(width));
  }
  for (const one of itemsOf(report.root).filter(item => item.within === key)) {
    const inner = Math.max(1, Math.round(one.box.width * by));
    setItem(report, one.key, 'width', String(inner));
    setItem(report, one.key, 'x', String(Math.round(numberIn(one.element, 'x') * by)));
  }
}

/* ---- where things are ---------------------------------------------------------------------------------------------------------- */

/* Adds an item to a section of a report, in the box it was drawn in, and answers the text of the report with it and
   the key of what was added. */
export function add(text: string, section: string, what: NewItem, box: Box): Edited {
  const report = open(text);
  const form = formIn(report);
  const place = placed(box, floats);
  const key = String(place.uuid);
  holds(report, section, box);
  const made = (): string => {
    switch (what.kind) {
      case 'text':
        return textMarkup(form, what.text, place);
      case 'chart':
        return chartMarkup(form, dayed(text, what.chart), place, periodOf(text, what.chart));
      case 'table': {
        const data = subOf(report, what.table.data);
        const group = what.table.group ? groupFor(report, data, what.table.group) : '';
        return tableMarkup(form, { ...what.table, data }, place, group);
      }
      case 'image':
        return imageMarkup(form, what.source, place);
      case 'line':
        return shapeMarkup(form, 'line', place);
      case 'box':
        return shapeMarkup(form, 'rectangle', place);
      case 'ellipse':
        return shapeMarkup(form, 'ellipse', place);
      default:
        return what satisfies never;
    }
  };
  const markup = made();
  report.insert(bandAt(section), markup);
  if (what.kind === 'text') {
    for (const [look, value] of membersIn(what.look ?? {})) {
      setLook(report, key, look, value);
    }
    timed(report, key, what.text);
    patterned(report, one => one === key);
  } else if (what.kind === 'chart' && what.chart.kind !== 'radar') {
    titled(report, key, what.chart, of => (of === 'labels' ? what.chart.labels || what.chart.kind === 'pie' : true));
  } else if (what.kind === 'table') {
    patterned(report, one => one === key);
    sized(report, key);
  }
  return { text: declared(report), keys: [key] };
}
/* Puts one item in its place, in its section or another. */
export function placeOne(report: Markup, key: string, to: { readonly box: Box; readonly section: string }): void {
  const item = itemsOf(report.root).find(one => one.key === key);
  if (!item || item.fixed) {
    return;
  }
  const isFramed = item.within !== undefined && to.section === item.section;
  if (!isFramed) {
    holds(report, to.section, to.box);
  }
  if (to.section !== item.section) {
    const markup = markupOf(report.text, report.find(named(key)));
    report.remove(named(key));
    report.insert(bandAt(to.section), markup);
  }
  /* one that has no id of its own is found by its place, which is another now */
  const own =
    to.section !== item.section && key.startsWith('@')
      ? (itemsOf(report.root)
          .filter(one => one.section === to.section && !one.within)
          .at(-1)?.key ?? key)
      : key;
  const held = isFramed ? itemsOf(report.root).find(one => one.key === item.within)?.box : undefined;
  const element = report.find(named(own));
  if (kindOf(element) === 'table' && Math.abs(to.box.width - item.box.width) >= 1) {
    widened(report, own, to.box.width / (item.box.width || 1));
  }
  const next: ReadonlyArray<readonly [string, number]> = [
    ['x', Math.max(0, to.box.x - (held?.x ?? 0))],
    ['y', Math.max(0, to.box.y - (held?.y ?? 0))],
    ['width', Math.max(1, to.box.width)],
    ['height', Math.max(1, to.box.height)],
  ];
  for (const [name, value] of next) {
    if (numberIn(report.find(named(own)), name) !== Math.round(value)) {
      setItem(report, own, name, String(Math.round(value)));
    }
  }
}
/* the items that are asked for, without those in another of them and the cells of tables, which go with their table */
function outermost(root: XmlElement, keys: readonly string[]): ReturnType<typeof itemsOf> {
  const all = new Map(itemsOf(root).map(one => [one.key, one]));
  const among = new Set(keys);
  const inside = (key: string | undefined): boolean => !!key && (among.has(key) || inside(all.get(key)?.within));
  return [...among].flatMap(key => {
    const item = all.get(key);
    return item && !item.fixed && !inside(item.within) ? [item] : [];
  });
}
/* Takes items out of the report. */
export function remove(text: string, keys: readonly string[]): string {
  const report = open(text);
  /* from the last on, so that one that is found by its place is still there */
  const all = outermost(report.root, keys).sort((a, b) => b.element.span.start - a.element.span.start);
  for (const { key } of all) {
    report.remove(named(key));
  }
  return report.text;
}
/* Puts items in front of others or behind them. */
export function order(text: string, keys: readonly string[], to: Ordering): string {
  const { root } = readXml(text);
  const moving = root ? outermost(root, keys) : [];
  const [first] = moving;
  if (!root || !first) {
    return text;
  }
  const beside = itemsOf(root).filter(one => one.section === first.section && one.within === first.within);
  const next = moved(
    beside.map(one => one.key),
    new Set(moving.map(one => one.key)),
    to,
  );
  const markups = new Map(beside.map(one => [one.key, text.slice(one.element.span.start, one.element.span.end)]));
  return applied(
    text,
    beside.flatMap(({ key, element }, at) => {
      const own = next[at];
      return own === undefined || own === key ? [] : [{ ...element.span, text: markups.get(own) ?? '' }];
    }),
  );
}
export const copied = (text: string, keys: readonly string[]): string[] => {
  const { root } = readXml(text);
  return (root ? outermost(root, keys) : []).map(({ key, box }) => {
    /* from the corner of its section, whatever held it */
    const copy = open(text);
    setItem(copy, key, 'x', String(Math.round(box.x)));
    setItem(copy, key, 'y', String(Math.round(box.y)));
    return markupOf(copy.text, copy.find(named(key)));
  });
};
/* Puts copied items in a section. */
export function pasted(
  text: string,
  section: string,
  copies: readonly string[],
  by: { readonly x: number; readonly y: number },
): Edited {
  const report = open(text);
  const form = formIn(report);
  const keys = copies.map(copy => {
    if (/^\s*<element\b/.test(copy) !== (form === 7)) {
      throw new Error(
        'It was copied from a report of another version of JasperReports, which writes its items otherwise.',
      );
    }
    /* everything in it gets an id of its own */
    const markup = copy.replace(/\buuid="[^"]*"/g, () => `uuid="${newUuid()}"`);
    sectionMade(report, section, 20);
    report.insert(bandAt(section), markup);
    const last = itemsOf(report.root)
      .filter(one => one.section === section && !one.within)
      .at(-1);
    if (!last) {
      throw new Error('There is nothing to paste.');
    }
    if (last.key.startsWith('@')) {
      setItem(report, last.key, 'uuid', newUuid());
    }
    const own =
      itemsOf(report.root)
        .filter(one => one.section === section && !one.within)
        .at(-1) ?? last;
    const box = { ...own.box, x: Math.max(0, own.box.x + by.x), y: Math.max(0, own.box.y + by.y) };
    holds(report, section, box);
    setItem(report, own.key, 'key', null);
    setItem(report, own.key, 'x', String(Math.round(box.x)));
    setItem(report, own.key, 'y', String(Math.round(box.y)));
    return own.key;
  });
  return { text: declared(report), keys };
}
