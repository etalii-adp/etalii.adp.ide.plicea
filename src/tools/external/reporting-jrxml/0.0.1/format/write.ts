/* A JasperReports report changed: each change is a few splices in its text, in the form the report is written in, so
   whatever Plicea does not know of it stays as Jaspersoft Studio or another program wrote it. What a report measures of
   its rows is a variable it declares: one that is asked for by the name Plicea gives it is declared with the change. */
import {
  type Find,
  type Markup,
  type PageSize,
  type Parameter,
  type ReportFormat,
  type Sheet,
  type ValueKind,
  attributeOf,
  childOf,
  childrenOf,
  csvOf,
  readDate,
  tag,
  valueOf,
} from '../../../../libraries/library-report/0.0.1/public';
import { bandAt, formIn, open, sectionMade, setItem, top } from './write/edit';
import { readJrxml, scopesIn } from './reading/read-jrxml';
import { itemsOf } from './reading/read-items';
import { MEASURED, isExpression, javaIn, quoted } from './expression';
import { joined } from './markup-items';
import { ABOUT, HEADED, MAIN, READER, SAMPLE, heldBy, queryIn, subsIn, typeOfClass } from './reading/data';
import { newUuid, uuidOf } from '../disk/values';
import { applied, elementsOf, readXml } from '../../../../libraries/library-xml/0.0.1/public';
import { everyOf, isJava, set } from './write/write-look';
import { add, copied, order, pasted, placeOne, remove, table } from './write/write-items';
import { chart } from './write/write-chart';
import { membersIn } from '../../../../../core/platform/fields';

/* ---- the page, the sections and the data ---------------------------------------------------------------------------------------- */

const PAGE: Readonly<Record<keyof PageSize, string>> = {
  width: 'pageWidth',
  height: 'pageHeight',
  left: 'leftMargin',
  right: 'rightMargin',
  top: 'topMargin',
  bottom: 'bottomMargin',
};
function page(text: string, change: Partial<PageSize>): string {
  const report = open(text);
  for (const [name, value] of membersIn(change)) {
    report.setAttribute(top, PAGE[name], String(Math.round(value)));
  }
  const { page: now } = readJrxml(report.text);
  const columns = Number(attributeOf(report.root, 'columnCount')) || 1;
  const apart = Number(attributeOf(report.root, 'columnSpacing')) || 0;
  const wide = Math.floor((now.width - now.left - now.right - apart * (columns - 1)) / columns);
  if (wide < 1) {
    throw new Error('The margins leave no room on the page.');
  }
  report.setAttribute(top, 'columnWidth', String(wide));
  return report.text;
}
function section(text: string, key: string, height: number): string {
  const report = open(text);
  const [name = ''] = key.split(':');
  if (height <= 0) {
    const holder: Find = root => childOf(root, name);
    const alone = !key.startsWith('group') && childrenOf(holder(report.root), 'band').length < 2;
    report.remove(alone ? holder : bandAt(key));
    return report.text;
  }
  sectionMade(report, key, height);
  const least = itemsOf(report.root)
    .filter(one => one.section === key && !one.within)
    .reduce((most, one) => Math.max(most, one.box.y + one.box.height), 0);
  report.setAttribute(bandAt(key), 'height', String(Math.round(Math.max(height, least, 1))));
  return report.text;
}
function setProperty(report: Markup, held: Find, name: string, value: string | null): void {
  const own: Find = root => childrenOf(held(root), 'property').find(one => attributeOf(one, 'name') === name);
  if (value === null) {
    report.remove(own);
  } else if (own(report.root)) {
    report.setAttribute(own, 'value', value);
  } else {
    report.insert(held, tag('property', { name, value }));
  }
}
const CLASSES: Readonly<Record<ValueKind, string>> = {
  text: 'java.lang.String',
  number: 'java.lang.Double',
  date: 'java.util.Date',
  boolean: 'java.lang.Boolean',
};
/* the rows as the reader of the report takes them: the dates of a field all in one way of writing them */
function plainRows(sheet: Sheet): { sheet: Sheet; pattern?: string } {
  const dates = sheet.fields.flatMap((one, at) => (one.type === 'date' ? [at] : []));
  const all = dates.flatMap(at => sheet.rows.flatMap(row => valueOf(row[at], 'date') ?? []));
  const isDay = all.every(one => one instanceof Date && one.getTime() % 86_400_000 === 0);
  return {
    sheet: {
      fields: sheet.fields,
      rows: sheet.rows.map(row =>
        sheet.fields.map((field, at) => {
          const said = row[at] ?? '';
          const value = field.type === 'date' ? valueOf(said, 'date') : null;
          return value instanceof Date
            ? value
                .toISOString()
                .slice(0, isDay ? 10 : 16)
                .replace('T', ' ')
            : said;
        }),
      ),
    },
    ...(dates.length ? { pattern: isDay ? 'yyyy-MM-dd' : 'yyyy-MM-dd HH:mm' } : {}),
  };
}
/* the reader of the rows of a data set, a line of Java for each row */
function readerOf(sheet: Sheet): string {
  const lines = csvOf(sheet)
    .split('\n')
    .map(line => quoted(`${line}\n`));
  if (lines.reduce((sum, one) => sum + one.length, 0) < 60_000) {
    return `new java.io.StringReader(\n${lines.map(one => `  ${one}`).join(' +\n')}\n)`;
  }
  return `new java.io.StringReader(${joined(lines)})`;
}
const NAME = /^[A-Za-z_]\w*$/;
function rows(text: string, name: string, given: Sheet): string {
  const report = open(text);
  if (!NAME.test(name)) {
    throw new Error('The name of a data set is made of letters, digits and _, and starts with a letter.');
  }
  const wrong = given.fields.find(one => !NAME.test(one.name));
  if (wrong) {
    throw new Error(
      `"${wrong.name}" is no name of a field: it is made of letters, digits and _, and starts with a letter.`,
    );
  }
  const seven = formIn(report) === 7;
  const known = readJrxml(text).data.find(one => one.name === name);
  if (known?.kept === 'file') {
    throw new Error(
      `The rows of "${name}" are in the file "${known.file?.path ?? ''}" beside the report: change them there.`,
    );
  }
  const held: Find = root => heldBy(root, name);
  if (known?.kept === 'query') {
    /* the rows a server gives stay the server's: what is given here is a sample, for looking at it here */
    setProperty(report, held, SAMPLE, csvOf(given));
    return report.text;
  }
  if (!known && name !== MAIN) {
    report.insert(top, tag(seven ? 'dataset' : 'subDataset', { name, uuid: newUuid() }));
  }
  const { sheet, pattern } = plainRows(given);
  const parameterOf =
    (one: string): Find =>
    root =>
      childrenOf(held(root), 'parameter').find(found => attributeOf(found, 'name') === one);
  for (const [one, type, value] of [
    [READER, 'java.io.Reader', readerOf(sheet)],
    [HEADED, 'java.lang.Boolean', 'true'],
  ] as const) {
    if (!parameterOf(one)(report.root)) {
      report.insert(
        held,
        tag('parameter', { name: one, class: type, [seven ? 'forPrompting' : 'isForPrompting']: 'false' }),
      );
    }
    report.setText(parameterOf(one), 'defaultValueExpression', value, true);
  }
  setProperty(report, held, 'net.sf.jasperreports.csv.locale.code', 'en');
  setProperty(report, held, 'net.sf.jasperreports.csv.date.pattern', pattern ?? null);
  if (!queryIn(report.find(held))) {
    report.insert(held, tag(seven ? 'query' : 'queryString', { language: 'csv' }, '<![CDATA[]]>'));
  }
  /* a field that stays keeps what the report says of it beside its type */
  const names = new Set(sheet.fields.map(one => one.name));
  const gone: Find = root => childrenOf(held(root), 'field').find(one => !names.has(attributeOf(one, 'name') ?? ''));
  while (gone(report.root)) {
    report.remove(gone);
  }
  for (const field of sheet.fields) {
    const own: Find = root => childrenOf(held(root), 'field').find(one => attributeOf(one, 'name') === field.name);
    const now = own(report.root);
    if (!now) {
      report.insert(held, tag('field', { name: field.name, class: CLASSES[field.type] }));
    } else if (typeOfClass(attributeOf(now, 'class')) !== field.type) {
      report.setAttribute(own, 'class', CLASSES[field.type]);
    }
  }
  return report.text;
}
function removeData(text: string, name: string): string {
  const report = open(text);
  if (name !== MAIN || subsIn(report.root).some(one => attributeOf(one, 'name') === MAIN)) {
    if (!subsIn(report.root).some(one => attributeOf(one, 'name') === name)) {
      throw new Error(`The report has no data set "${name}".`);
    }
    report.remove(root => heldBy(root, name));
    return report.text;
  }
  /* the rows of the report itself: what they are read with and their fields */
  const own: Find = root =>
    elementsOf(root).find(
      one =>
        ['queryString', 'query', 'field', 'sortField', 'filterExpression'].includes(one.local) ||
        (one.local === 'parameter' && [READER, HEADED].includes(attributeOf(one, 'name') ?? '')) ||
        (one.local === 'property' && attributeOf(one, 'name') === SAMPLE),
    );
  while (own(report.root)) {
    report.remove(own);
  }
  return report.text;
}
function renameField(text: string, data: string, from: string, to: string): string {
  const { root } = readXml(text);
  const held = root && heldBy(root, data);
  const fields = childrenOf(held, 'field');
  const set = readJrxml(text).data.find(one => one.name === data);
  if (!root || !held || set?.kept !== 'rows') {
    throw new Error(`The report holds no rows of "${data}".`);
  }
  if (!NAME.test(to)) {
    throw new Error('The name of a field is made of letters, digits and _, and starts with a letter.');
  }
  if (fields.some(one => attributeOf(one, 'name') === to)) {
    throw new Error(`"${data}" has a field "${to}" already.`);
  }
  /* everything that asks for it in this data set, its variables named after it as well, from the end of the text on */
  const scopes = scopesIn(root);
  const measured = Object.keys(MEASURED).map(one => [`${from}_${one}`, `${to}_${one}`] as const);
  const splices: Array<{ start: number; end: number; text: string }> = [];
  for (const element of everyOf(root)) {
    if (isJava(element) && scopes.get(element) === data) {
      const now = text.slice(element.tag.end, element.close?.start ?? element.tag.end);
      let next = now.split(`$F{${from}}`).join(`$F{${to}}`);
      for (const [was, is] of measured) {
        next = next.split(`$V{${was}}`).join(`$V{${is}}`);
      }
      if (next !== now) {
        splices.push({ start: element.tag.end, end: element.close?.start ?? element.tag.end, text: next });
      }
    }
  }
  for (const one of elementsOf(held)) {
    const name = one.attributes.find(found => found.name === 'name');
    const next =
      one.local === 'variable'
        ? measured.find(([was]) => was === name?.value)?.[1]
        : (one.local === 'field' || one.local === 'sortField') && name?.value === from
          ? to
          : undefined;
    if (name && next) {
      splices.push({ ...name.valueSpan, text: next });
    }
  }
  const now = applied(
    text,
    splices.sort((a, b) => a.start - b.start),
  );
  const sheet = set.sheet ?? { fields: [], rows: [] };
  return rows(now, data, {
    fields: sheet.fields.map(one => (one.name === from ? { ...one, name: to } : one)),
    rows: sheet.rows,
  });
}
/* the value a parameter starts with, as Java of its type */
function defaultOf(value: string, type: ValueKind): string {
  if (isExpression(value)) {
    return javaIn(value);
  }
  const said = value.trim();
  if (type === 'boolean') {
    return /^(?:true|yes|1)$/i.test(said) ? 'true' : 'false';
  }
  if (type === 'number') {
    if (!/^-?\d+(?:\.\d+)?$/.test(said)) {
      throw new Error(`"${value}" is no number.`);
    }
    return `${said}d`;
  }
  if (type === 'date') {
    const date = readDate(said);
    if (!date) {
      throw new Error(`"${value}" is no date.`);
    }
    return `java.sql.Timestamp.valueOf("${date.toISOString().slice(0, 19).replace('T', ' ')}")`;
  }
  return quoted(value);
}
function parameter(text: string, name: string, to: Partial<Parameter> | null): string {
  const report = open(text);
  const seven = formIn(report) === 7;
  const own: Find = root => childrenOf(root, 'parameter').find(one => attributeOf(one, 'name') === name);
  if (to === null) {
    report.remove(own);
    return report.text;
  }
  if (!own(report.root)) {
    if (!NAME.test(name)) {
      throw new Error('The name of a parameter is made of letters, digits and _, and starts with a letter.');
    }
    report.insert(top, tag('parameter', { name, class: CLASSES[to.type ?? 'text'] }));
  }
  if (to.type) {
    report.setAttribute(own, 'class', CLASSES[to.type]);
  }
  if (to.prompt !== undefined) {
    report.setText(own, seven ? 'description' : 'parameterDescription', to.prompt || null, true);
  }
  if (to.value !== undefined) {
    const type = typeOfClass(attributeOf(report.find(own), 'class'));
    report.setText(own, 'defaultValueExpression', to.value ? defaultOf(to.value, type) : null, true);
  }
  return report.text;
}

export const write: ReportFormat['write'] = {
  add,
  place(text, places) {
    const report = open(text);
    for (const [key, to] of places) {
      placeOne(report, key, to);
    }
    return report.text;
  },
  set,
  chart,
  table,
  remove,
  order,
  copied,
  pasted,
  page,
  section,
  about(text, about) {
    const report = open(text);
    setProperty(report, top, ABOUT, about || null);
    return report.text;
  },
  rows,
  renameField,
  identified(text, key, id) {
    const report = open(text);
    setItem(report, key, 'uuid', uuidOf(id));
    return report.text;
  },
  removeData,
  parameter,
};
