/* A report definition changed: each change is a few splices in its text, so whatever Plicea does not know of the report
   stays as another program wrote it, and a change can be read in git. */
import { escaped } from '../../../../../libraries/library-xml/0.0.1/public';
import {
  type Find,
  type Markup,
  type Parameter,
  type ReportFormat,
  type Sheet,
  attributeOf,
  childOf,
  childrenOf,
  escapedName,
  markupOf,
  said,
  saidAt,
  tag,
} from '../../../../../libraries/library-report/0.0.1/public';
import { ID, open, penOf } from '../edit';
import { readRdl } from '../reading/read-rdl';
import { PROVIDERS, SAMPLE } from '../reading/read-items';
import { add, copied, order, page, pasted, placeOne, remove, section, set } from './write-items';
import { chart, table } from './write-regions';
import { nonEmpty } from '../../../../../../core/platform/present';

const TYPES = { text: 'String', number: 'Decimal', date: 'Date', boolean: 'Boolean' } as const;
const CLR = {
  text: 'System.String',
  number: 'System.Decimal',
  date: 'System.DateTime',
  boolean: 'System.Boolean',
} as const;
const SOURCE = 'Rows';
const attribute = (value: string): string => escaped(value).replace(/\r?\n/g, '&#10;');
function rows(text: string, name: string, sheet: Sheet): string {
  const report = open(text);
  if (!/^[A-Za-z_]\w*$/.test(name)) {
    throw new Error('The name of a data set is made of letters, digits and _, and starts with a letter.');
  }
  const wrong = sheet.fields.find(one => !/^[A-Za-z_]\w*$/.test(one.name));
  if (wrong) {
    throw new Error(
      `"${wrong.name}" is no name of a field: it is made of letters, digits and _, and starts with a letter.`,
    );
  }
  const model = readRdl(text);
  const known = model.data.find(one => one.name === name);
  const set: Find = root =>
    childrenOf(childOf(root, 'DataSets'), 'DataSet').find(one => attributeOf(one, 'Name') === name);
  if (known?.kept === 'query') {
    /* the rows of a server's data set stay the server's: what is given here is a sample, for looking at it here */
    const csv = [sheet.fields.map(one => one.name), ...sheet.rows]
      .map(row => row.map(cell => (/[",\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell)).join(','))
      .join('\n');
    const kept: Find = root =>
      childrenOf(childOf(root, 'CustomProperties'), 'CustomProperty').find(
        one => saidAt(one, 'Name') === SAMPLE + name,
      );
    if (!kept(report.root)) {
      report.insert(
        report.reach(root => root, 'CustomProperties'),
        tag('CustomProperty', {}, said('Name', SAMPLE + name), said('Value', '')),
      );
    }
    report.setText(kept, 'Value', csv);
    return report.text;
  }
  const command = [
    '<Query>',
    '  <XmlData>',
    '    <Rows>',
    ...sheet.rows.map(
      row =>
        `      <Row${sheet.fields.map((field, at) => (row[at] ? ` ${field.name}="${attribute(row[at])}"` : '')).join('')} />`,
    ),
    '    </Rows>',
    '  </XmlData>',
    `  <ElementPath>Rows {}/Row {${sheet.fields.map(field => `@${field.name}(${TYPES[field.type]})`).join(', ')}}</ElementPath>`,
    '</Query>',
  ].join('\n');
  const reckoned = childrenOf(childOf(set(report.root), 'Fields'), 'Field')
    .filter(one => childOf(one, 'Value'))
    .map(one => markupOf(text, one));
  const fields = tag(
    'Fields',
    {},
    ...sheet.fields.map(field =>
      tag('Field', { Name: field.name }, said('DataField', field.name), prefixed(report, 'TypeName', CLR[field.type])),
    ),
    ...reckoned,
  );
  if (known) {
    report.setText(set, 'Query/CommandText', command);
    const at: Find = root => childOf(set(root), 'Fields');
    if (at(report.root)) {
      report.replace(at, fields);
    } else {
      report.insert(set, fields);
    }
    return report.text;
  }
  const source = childrenOf(childOf(report.root, 'DataSources'), 'DataSource').find(one =>
    PROVIDERS.includes((saidAt(one, 'ConnectionProperties/DataProvider') ?? '').toUpperCase()),
  );
  if (!source) {
    report.insert(
      report.reach(root => root, 'DataSources'),
      tag(
        'DataSource',
        { Name: SOURCE },
        tag('ConnectionProperties', {}, said('DataProvider', 'XML'), said('ConnectString', '')),
      ),
    );
  }
  report.insert(
    report.reach(root => root, 'DataSets'),
    tag(
      'DataSet',
      { Name: name },
      tag(
        'Query',
        {},
        said('DataSourceName', nonEmpty(source && attributeOf(source, 'Name')) ?? SOURCE),
        said('CommandText', ''),
      ),
      fields,
    ),
  );
  report.setText(set, 'Query/CommandText', command);
  return report.text;
}
/* an element of the designer's own namespace, where the report names it */
const prefixed = (report: Markup, name: string, text: string): string | false => {
  const prefix = report.root.attributes
    .find(one => one.name.startsWith('xmlns:') && one.value.endsWith('/reportdesigner'))
    ?.name.slice(6);
  return prefix ? said(`${prefix}:${name}`, text) : false;
};
function removeData(text: string, name: string): string {
  const report = open(text);
  const sets = childrenOf(childOf(report.root, 'DataSets'), 'DataSet');
  const at = sets.findIndex(one => attributeOf(one, 'Name') === name);
  if (at < 0) {
    throw new Error(`The report has no data set "${name}".`);
  }
  report.remove(root =>
    sets.length === 1 ? childOf(root, 'DataSets') : childrenOf(childOf(root, 'DataSets'), 'DataSet')[at],
  );
  report.remove(root => {
    const all = childrenOf(childOf(root, 'CustomProperties'), 'CustomProperty');
    const own = all.find(one => saidAt(one, 'Name') === SAMPLE + name);
    return own && all.length === 1 ? childOf(root, 'CustomProperties') : own;
  });
  return report.text;
}
const KIND = { text: 'String', number: 'Float', date: 'DateTime', boolean: 'Boolean' } as const;
function parameter(text: string, name: string, to: Partial<Parameter> | null): string {
  const report = open(text);
  const own: Find = root =>
    childrenOf(childOf(root, 'ReportParameters'), 'ReportParameter').find(one => attributeOf(one, 'Name') === name);
  if (to === null) {
    const all = childrenOf(childOf(report.root, 'ReportParameters'), 'ReportParameter');
    report.remove(root => (all.length === 1 ? childOf(root, 'ReportParameters') : own(root)));
  } else {
    if (!own(report.root)) {
      if (!/^[A-Za-z_]\w*$/.test(name)) {
        throw new Error('The name of a parameter is made of letters, digits and _, and starts with a letter.');
      }
      report.insert(
        report.reach(root => root, 'ReportParameters'),
        tag('ReportParameter', { Name: name }, said('DataType', 'String'), said('Prompt', to.prompt ?? name)),
      );
    }
    if (to.type) {
      report.setText(own, 'DataType', KIND[to.type]);
    }
    if (to.prompt !== undefined) {
      report.setText(own, 'Prompt', to.prompt);
    }
    if (to.value !== undefined) {
      if (to.value) {
        report.setText(own, 'DefaultValue/Values/Value', to.value);
      } else {
        report.remove(root => childOf(own(root), 'DefaultValue'));
      }
    }
  }
  /* a report of 2016 or later says where each parameter is asked, and is refused where the two do not agree */
  const names = childrenOf(childOf(report.root, 'ReportParameters'), 'ReportParameter').map(
    one => attributeOf(one, 'Name') ?? '',
  );
  if (/\/20(?:1[6-9]|[2-9]\d)\//.test(attributeOf(report.root, 'xmlns') ?? '')) {
    report.remove(root => childOf(root, 'ReportParametersLayout'));
    if (names.length) {
      report.insert(
        root => root,
        tag(
          'ReportParametersLayout',
          {},
          tag(
            'GridLayoutDefinition',
            {},
            said('NumberOfColumns', '4'),
            said('NumberOfRows', String(Math.max(2, Math.ceil(names.length / 4)))),
            tag(
              'CellDefinitions',
              {},
              ...names.map((one, at) =>
                tag(
                  'CellDefinition',
                  {},
                  said('ColumnIndex', String(at % 4)),
                  said('RowIndex', String(Math.floor(at / 4))),
                  said('ParameterName', one),
                ),
              ),
            ),
          ),
        ),
      );
    }
  }
  return report.text;
}

export const write: ReportFormat['write'] = {
  add,
  place(text, places) {
    const report = open(text);
    const pen = penOf(text);
    for (const [key, to] of places) {
      placeOne(report, key, to, pen);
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
    report.setText(root => root, 'Description', about || null);
    return report.text;
  },
  rows,
  renameField(text, data, from, to) {
    const report = readRdl(text);
    const set = report.data.find(one => one.name === data);
    if (!set?.sheet) {
      throw new Error(`The report holds no rows of "${data}".`);
    }
    if (set.fields.some(one => one.name === to)) {
      throw new Error(`"${data}" has a field "${to}" already.`);
    }
    const sheet = {
      fields: set.sheet.fields.map(one => (one.name === from ? { ...one, name: to } : one)),
      rows: set.sheet.rows,
    };
    const now = rows(text, data, sheet);
    /* another data set that has a field of the name keeps what asks for it */
    return report.data.some(one => one.name !== data && one.fields.some(field => field.name === from))
      ? now
      : now.replace(
          new RegExp(String.raw`(Fields!)${escapedName(from)}(?!\w)`, 'g'),
          (_, before: string) => before + to,
        );
  },
  identified: (text, key, id) => set(text, [key], { name: ID + id }).text,
  removeData,
  parameter,
};
