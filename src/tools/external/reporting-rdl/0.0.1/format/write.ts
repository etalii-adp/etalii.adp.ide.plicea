/* A report definition changed: each change is a few splices in its text, so whatever Plicea does not know of the report
   stays as another program wrote it, and a change can be read in git. */
import {
  attributeOf,
  allOf,
  childOf,
  childrenOf,
  escapedName,
  Markup,
  markupOf,
  said,
  saidAt,
  tag,
  under,
  type Box,
  type ChartSaid,
  type Edited,
  type Find,
  type ItemChange,
  type LookName,
  type NewItem,
  type Ordering,
  type PageSize,
  type Parameter,
  type ReportFormat,
  type Sheet,
  type TableSaid,
} from '../../../../libraries/library-report/0.0.1/public';
import { elementsOf, escaped, readXml, type XmlElement } from '../../../../libraries/library-xml/0.0.1/public';
import { isExpression } from './expression';
import {
  categories,
  categoryOf,
  cellsFor,
  chartData,
  chartMarkup,
  label,
  legends,
  palette,
  paragraphs,
  ranges,
  seriesMembers,
  tableMarkup,
  tableParts,
  textbox,
  titles,
  type ColumnCells,
  type Pen,
} from './markup';
import {
  BODY,
  elementNamed,
  gaugeIn,
  gridOf,
  HEADER,
  KINDS,
  pageOf,
  partOf,
  partsIn,
  PROVIDERS,
  readRdl,
  SAMPLE,
  sectionIn,
  textIn,
} from './read';
import { lengthOf, pointsOf, unitOf } from './units';

const PLACE = ['Top', 'Left', 'Height', 'Width', 'ZIndex'];
const ORDERS: Readonly<Record<string, readonly string[]>> = {
  Report: [
    'Description',
    'Author',
    'AutoRefresh',
    'DataSources',
    'DataSets',
    'ReportSections',
    'Body',
    'Width',
    'Page',
    'ReportParameters',
    'ReportParametersLayout',
    'Code',
    'EmbeddedImages',
    'Language',
    'CustomProperties',
  ],
  ReportSection: ['Body', 'Width', 'Page'],
  Body: ['ReportItems', 'Height', 'Style'],
  Page: [
    'PageHeader',
    'PageFooter',
    'PageHeight',
    'PageWidth',
    'InteractiveHeight',
    'InteractiveWidth',
    'LeftMargin',
    'RightMargin',
    'TopMargin',
    'BottomMargin',
    'Style',
  ],
  PageHeader: ['Height', 'PrintOnFirstPage', 'PrintOnLastPage', 'ReportItems', 'Style'],
  PageFooter: ['Height', 'PrintOnFirstPage', 'PrintOnLastPage', 'ReportItems', 'Style'],
  Textbox: ['CanGrow', 'CanShrink', 'KeepTogether', 'Paragraphs', ...PLACE, 'Visibility', 'Style'],
  Chart: [
    'ChartCategoryHierarchy',
    'ChartSeriesHierarchy',
    'ChartData',
    'ChartAreas',
    'ChartLegends',
    'ChartTitles',
    'Palette',
    'ChartCustomPaletteColors',
    'DataSetName',
    ...PLACE,
    'Style',
  ],
  GaugePanel: ['RadialGauges', 'LinearGauges', 'GaugeLabels', 'DataSetName', ...PLACE, 'Style'],
  Tablix: [
    'TablixCorner',
    'TablixBody',
    'TablixColumnHierarchy',
    'TablixRowHierarchy',
    'DataSetName',
    ...PLACE,
    'Style',
  ],
  Image: ['Source', 'Value', 'MIMEType', 'Sizing', ...PLACE, 'Style'],
  Rectangle: ['ReportItems', 'KeepTogether', ...PLACE, 'Style'],
  DataSet: ['Query', 'Fields', 'Filters'],
  Style: ['Border', 'TopBorder', 'BottomBorder', 'LeftBorder', 'RightBorder'],
  Border: ['Color', 'Style', 'Width'],
};
const open = (text: string): Markup => new Markup(text, ORDERS);
/** What the name of an item that has an id of Plicea starts with. */
export const ID = 'id_';
const named =
  (key: string): Find =>
  root =>
    elementNamed(root, key);
const sectionOf =
  (key: string): Find =>
  root =>
    sectionIn(root, key);

/* the names that are taken in a report: those of its items and its groups */
function penOf(text: string): Pen & { readonly unit: string } {
  const { root } = readXml(text);
  const all = root ? allOf(root) : [];
  const taken = new Set(
    all.filter(one => KINDS[one.local] || one.local === 'Group').map(one => attributeOf(one, 'Name') ?? ''),
  );
  const unit =
    unitOf(saidAt(root && pageOf(root), 'PageWidth')) ?? unitOf(saidAt(root && partOf(root), 'Width')) ?? 'in';
  return {
    unit,
    length: points => lengthOf(points, unit),
    name: like => {
      const plain = like.replace(/\W+/g, '_').replace(/^[^A-Za-z]+/, '') || 'Item';
      let own = plain;
      for (let at = 1; taken.has(own); at++) {
        own = `${plain.replace(/(?<!\d)\d+$/, '')}${at}`;
      }
      taken.add(own);
      return own;
    },
  };
}
const placeOf = (pen: Pen, box: Box): string[] => [
  said('Top', pen.length(box.y)),
  said('Left', pen.length(box.x)),
  said('Height', pen.length(box.height)),
  said('Width', pen.length(box.width)),
];
/* a section as high and as wide as holds a box, made where the report has none */
function holds(report: Markup, section: string, box: Box, pen: Pen): void {
  if (!sectionIn(report.root, section)) {
    const page: Find = root => childOf(partOf(root), 'Page');
    if (!page(report.root)) {
      report.insert(partOf, '<Page/>');
    }
    report.insert(
      page,
      tag(
        section === HEADER ? 'PageHeader' : 'PageFooter',
        {},
        said('Height', pen.length(Math.max(36, box.y + box.height))),
        said('PrintOnFirstPage', 'true'),
        said('PrintOnLastPage', 'true'),
        tag('ReportItems', {}),
      ),
    );
  }
  const high = pointsOf(saidAt(sectionIn(report.root, section), 'Height')) ?? 0;
  if (box.y + box.height > high + 0.01) {
    report.setText(sectionOf(section), 'Height', pen.length(box.y + box.height));
  }
  const wide = pointsOf(saidAt(partOf(report.root), 'Width')) ?? 0;
  if (section === BODY && box.x + box.width > wide + 0.01) {
    report.setText(partOf, 'Width', pen.length(box.x + box.width));
  }
}

const LOOK_AT: Readonly<Record<LookName, string>> = {
  font: 'FontFamily',
  size: 'FontSize',
  bold: 'FontWeight',
  italic: 'FontStyle',
  underline: 'TextDecoration',
  colour: 'Color',
  fill: 'BackgroundColor',
  align: 'TextAlign',
  valign: 'VerticalAlign',
  format: 'Format',
  lineColour: 'Border/Color',
  lineWidth: 'Border/Width',
};
const WHERE: Readonly<Partial<Record<LookName, 'run' | 'paragraph'>>> = {
  font: 'run',
  size: 'run',
  bold: 'run',
  italic: 'run',
  underline: 'run',
  colour: 'run',
  format: 'run',
  align: 'paragraph',
};
const ON: Readonly<Partial<Record<LookName, string>>> = { bold: 'Bold', italic: 'Italic', underline: 'Underline' };
const ALIGNED: Readonly<Record<string, string>> = {
  left: 'Left',
  center: 'Center',
  right: 'Right',
  top: 'Top',
  middle: 'Middle',
  bottom: 'Bottom',
};
/* what a look is written as: null where nothing of it is said any more */
function writtenAs(look: LookName, value: string | null): string | null {
  if (value === null || value === '' || isExpression(value)) {
    return value || null;
  }
  const on = ON[look];
  if (on) {
    return value === 'true' ? on : null;
  }
  if (look === 'size' || look === 'lineWidth') {
    return /^[\d.]+$/.test(value) ? `${value}pt` : value;
  }
  return ALIGNED[value] ?? value;
}
/* every run, or every paragraph, of a text box, by its place */
function partsOfText(report: Markup, key: string, of: 'run' | 'paragraph'): Find[] {
  const found = (root: XmlElement): XmlElement[] => {
    const all = childrenOf(childOf(elementNamed(root, key), 'Paragraphs'), 'Paragraph');
    return of === 'paragraph' ? all : all.flatMap(one => childrenOf(childOf(one, 'TextRuns'), 'TextRun'));
  };
  return found(report.root).map((_, at) => root => found(root)[at]);
}
function setLook(report: Markup, key: string, look: LookName, asked: string | null): void {
  const element = report.find(named(key));
  const value = writtenAs(look, asked);
  const where = element.local === 'Textbox' && !childOf(element, 'Value') ? WHERE[look] : undefined;
  for (const one of where ? partsOfText(report, key, where) : [named(key)]) {
    report.setText(one, `Style/${LOOK_AT[look]}`, value);
  }
  if (look === 'lineColour' || look === 'lineWidth') {
    const border = under(elementNamed(report.root, key), 'Style/Border');
    const shown = !!value || (element.local === 'Line' ? true : !!saidAt(border, 'Color') || !!saidAt(border, 'Width'));
    report.setText(named(key), 'Style/Border/Style', shown ? 'Solid' : null);
  }
}
/* the markup of a style without the element around it */
const styleOf = (text: string, element: XmlElement | undefined): string => {
  const style = childOf(element, 'Style');
  return elementsOf(style ?? { ...NO_ELEMENT })
    .map(one => markupOf(text, one))
    .join('\n');
};
const NO_ELEMENT: XmlElement = {
  kind: 'element',
  name: '',
  local: '',
  attributes: [],
  children: [],
  span: { start: 0, end: 0 },
  tag: { start: 0, end: 0 },
  line: 0,
  column: 0,
};
function setWords(report: Markup, key: string, words: string): void {
  const element = report.find(named(key));
  if (element.local !== 'Textbox') {
    return;
  }
  if (childOf(element, 'Value')) {
    report.setText(named(key), 'Value', words);
    return;
  }
  const runs = partsOfText(report, key, 'run');
  const [only] = runs;
  if (only && runs.length === 1 && (isExpression(words) || !words.includes('\n'))) {
    report.setText(only, 'Value', words);
    return;
  }
  const [paragraph] = childrenOf(childOf(element, 'Paragraphs'), 'Paragraph');
  const [run] = childrenOf(childOf(paragraph, 'TextRuns'), 'TextRun');
  const made = paragraphs(words, styleOf(report.text, run), styleOf(report.text, paragraph));
  if (childOf(element, 'Paragraphs')) {
    report.replace(root => under(elementNamed(root, key), 'Paragraphs'), made);
  } else {
    report.insert(named(key), made);
  }
}

/* puts markup in the place of a child of an item, or adds it, or takes it away where there is none any more */
function put(report: Markup, key: string, path: string, markup: string | null): void {
  const at: Find = root => under(elementNamed(root, key), path);
  if (markup === null) {
    report.remove(at);
  } else if (at(report.root)) {
    report.replace(at, markup);
  } else {
    const names = path.split('/');
    report.insert(report.reach(named(key), names.slice(0, -1).join('/')), markup);
  }
}
const isDial = (chart: ChartSaid): boolean => chart.kind === 'gauge' || chart.kind === 'thermometer';
function chart(text: string, key: string, change: Partial<ChartSaid>): string {
  const report = open(text);
  const item = readRdl(text).items.get(key);
  const now = item?.chart;
  if (!item || !now) {
    throw new Error(`"${key}" is no chart of the report.`);
  }
  const next: ChartSaid = { ...now, ...change };
  const has = (...of: ReadonlyArray<keyof ChartSaid>): boolean => of.some(one => change[one] !== undefined);
  const pen = penOf(text);
  if (now.kind !== next.kind && (isDial(now) || isDial(next))) {
    /* a gauge is another element than a chart: it stands where the chart stood, under the same name */
    const element = report.find(named(key));
    const place = PLACE.flatMap(one => {
      const found = childOf(element, one);
      return found ? [markupOf(text, found)] : [];
    });
    report.replace(named(key), chartMarkup(pen, attributeOf(element, 'Name') ?? key, next, ...place));
    return report.text;
  }
  if (isDial(next)) {
    const scale = `${gaugeIn(report.find(named(key)))?.radial === false ? 'LinearGauges/LinearGauge/GaugeScales/LinearScale' : 'RadialGauges/RadialGauge/GaugeScales/RadialScale'}`;
    const pointer: Find = root => {
      const found = gaugeIn(elementNamed(root, key) ?? NO_ELEMENT);
      return elementsOf(childOf(found?.scale, 'GaugePointers') ?? NO_ELEMENT)[0];
    };
    if (has('series')) {
      report.setText(pointer, 'GaugeInputValue/Value', next.series[0]?.values.value ?? '');
      report.setText(pointer, 'Style/BackgroundColor', next.series[0]?.colour ?? null);
    }
    if (has('min')) {
      report.setText(named(key), `${scale}/MinimumValue/Value`, next.min || '0');
    }
    if (has('max')) {
      report.setText(named(key), `${scale}/MaximumValue/Value`, next.max || '100');
    }
    if (has('format')) {
      report.setText(named(key), `${scale}/ScaleLabels/Style/Format`, next.format || null);
    }
    if (has('ranges')) {
      put(report, key, `${scale}/ScaleRanges`, next.ranges.length ? ranges(next) : null);
    }
    if (has('title')) {
      const at = 'GaugeLabels/GaugeLabel/Text';
      if (next.title && under(report.find(named(key)), at)) {
        report.setText(named(key), at, next.title);
      } else {
        put(report, key, 'GaugeLabels', next.title ? label(next.title) : null);
      }
    }
  } else {
    const kinds = has('kind', 'series', 'labels', 'group');
    const name = attributeOf(report.find(named(key)), 'Name') ?? 'Chart';
    if (has('category') || (has('kind', 'series') && categoryOf(next) !== categoryOf(now))) {
      put(report, key, 'ChartCategoryHierarchy', categories(pen, name, next));
    }
    if (kinds) {
      /* the kinds of a chart are those of its series: one of its own stays only where it is not the whole that changes */
      const own = has('kind') ? { ...next, series: next.series.map(({ kind: _, ...one }) => one) } : next;
      put(report, key, 'ChartSeriesHierarchy', seriesMembers(pen, name, own));
      put(report, key, 'ChartData', chartData(own));
    }
    if (has('kind') && (next.kind === 'time') !== (now.kind === 'time')) {
      report.setText(named(key), `${CATEGORY}/Scalar`, next.kind === 'time' ? 'true' : null);
    }
    if (has('title')) {
      const at = 'ChartTitles/ChartTitle/Caption';
      if (next.title && under(report.find(named(key)), at)) {
        report.setText(named(key), at, next.title);
      } else {
        put(report, key, 'ChartTitles', next.title ? titles(next.title) : null);
      }
    }
    if (has('legend')) {
      put(report, key, 'ChartLegends', legends(next.legend));
    }
    if (has('categoryTitle')) {
      report.setText(named(key), `${CATEGORY}/ChartAxisTitle/Caption`, next.categoryTitle);
    }
    if (has('valueTitle')) {
      report.setText(named(key), `${VALUE}/ChartAxisTitle/Caption`, next.valueTitle);
    }
    if (has('min')) {
      report.setText(named(key), `${VALUE}/Minimum`, next.min || null);
    }
    if (has('max')) {
      report.setText(named(key), `${VALUE}/Maximum`, next.max || null);
    }
    if (has('format')) {
      report.setText(named(key), `${VALUE}/Style/Format`, next.format || null);
    }
    if (has('palette')) {
      report.setText(named(key), 'Palette', next.palette.length ? 'Custom' : null);
      put(report, key, 'ChartCustomPaletteColors', next.palette.length ? palette(next.palette) : null);
    }
  }
  if (has('data')) {
    report.setText(named(key), 'DataSetName', next.data || null);
  }
  return report.text;
}
const CATEGORY = 'ChartAreas/ChartArea/ChartCategoryAxes/ChartAxis';
const VALUE = 'ChartAreas/ChartArea/ChartValueAxes/ChartAxis';

/* ---- tables ----------------------------------------------------------------------------------------------------------- */

/* the markup of a cell with other words, another format or another side, and else as it is */
function redone(
  markup: string,
  change: { text?: string; format?: string | null; align?: string | null; name?: string },
): string {
  const cell = open(`<Report>${markup}</Report>`);
  const key = attributeOf(elementsOf(cell.root)[0] ?? cell.root, 'Name') ?? '';
  if (change.text !== undefined) {
    setWords(cell, key, change.text);
  }
  if (change.format !== undefined) {
    setLook(cell, key, 'format', change.format);
  }
  if (change.align !== undefined) {
    setLook(cell, key, 'align', change.align);
  }
  if (change.name) {
    cell.setAttribute(named(key), 'Name', change.name);
  }
  return cell.text.slice('<Report>'.length, -'</Report>'.length);
}
function table(text: string, key: string, change: Partial<TableSaid>): string {
  const report = open(text);
  const now = readRdl(text).items.get(key)?.table;
  const element = report.find(named(key));
  if (!now) {
    throw new Error(`"${key}" is no table of columns: change it in the text of the report.`);
  }
  const next: TableSaid = { ...now, ...change };
  if (change.data !== undefined) {
    report.setText(named(key), 'DataSetName', next.data || null);
  }
  if (!change.columns && change.group === undefined && change.summary === undefined) {
    return report.text;
  }
  if (!next.columns.length) {
    throw new Error('A table has at least one column.');
  }
  const grid = gridOf(element);
  const parts = partsIn(grid) ?? { by: '' };
  const pen = penOf(text);
  const markupAt = (row: number | undefined, column: number): string | undefined => {
    const item = row === undefined ? undefined : grid.cells[row]?.[column]?.item;
    return item && markupOf(text, item);
  };
  const main = parts.detail ?? parts.groupRow;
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
  const from = next.columns.map(one => claim(find(old => old.value === one.value && old.header === one.header)));
  next.columns.forEach((one, at) => {
    from[at] ??= claim(find(old => old.value === one.value) ?? find(old => !!old.header && old.header === one.header));
  });
  if (next.columns.length === now.columns.length) {
    next.columns.forEach((_, at) => {
      from[at] ??= claim(at);
    });
  }
  const totals = next.columns.some(one => one.total);
  const columns = next.columns.map((one, at): ColumnCells => {
    const old = from[at];
    /* a new column looks as the last one does */
    const like = old ?? now.columns.length - 1;
    const before = now.columns[like];
    const fresh = cellsFor(pen, one, at ? undefined : next.group);
    const cell = (row: number | undefined, words: string, made: string, formats: boolean): string => {
      const markup = markupAt(row, like);
      const box = row === undefined ? undefined : grid.cells[row]?.[like]?.item;
      if (!markup || box?.local !== 'Textbox') {
        return made;
      }
      return redone(markup, {
        ...(textIn(box) === words ? {} : { text: words }),
        ...(formats && before?.format !== one.format ? { format: one.format ?? null } : {}),
        ...(before?.align === one.align ? {} : { align: one.align ?? null }),
        ...(old === undefined ? { name: pen.name(attributeOf(box, 'Name') ?? 'Cell') } : {}),
      });
    };
    const group = at
      ? undefined
      : parts.groupRow !== undefined && parts.detail !== undefined
        ? markupAt(parts.groupRow, 0)
        : undefined;
    return {
      header: cell(parts.header, one.header, fresh.header, false),
      group: group && next.group === now.group ? group : group ? redone(group, { text: next.group }) : fresh.group,
      detail: cell(main, one.value, fresh.detail, true),
      total: cell(parts.total, one.total ?? '', fresh.total, true),
      width: one.width,
    };
  });
  const high = (row: number | undefined, or: number): number => (row === undefined ? or : (grid.heights[row] ?? or));
  const made = tableParts(pen, key, columns, {
    header: parts.header !== undefined || next.columns.some(one => one.header),
    groupRow: !!next.group && (parts.groupRow !== undefined || !now.group || now.summary),
    detail: !next.summary || !next.group,
    total: totals || (parts.total !== undefined && !change.columns),
    by: next.group,
    heights: {
      header: high(parts.header, 18),
      group: high(parts.groupRow, 18),
      detail: high(main, 18),
      total: high(parts.total, 18),
    },
  });
  ['TablixBody', 'TablixColumnHierarchy', 'TablixRowHierarchy'].forEach((name, at) => {
    /* the hierarchies are written anew only where the rows or the columns are others */
    put(report, key, name, made[at] ?? null);
  });
  const wide = next.columns.reduce((sum, one) => sum + one.width, 0);
  report.setText(named(key), 'Width', pen.length(wide));
  const heights = childrenOf(under(elementNamed(report.root, key), 'TablixBody/TablixRows'), 'TablixRow').reduce(
    (sum, one) => sum + (pointsOf(saidAt(one, 'Height')) ?? 0),
    0,
  );
  report.setText(named(key), 'Height', pen.length(heights));
  return report.text;
}

/* ---- where things are ---------------------------------------------------------------------------------------------------- */

function addMarkup(report: Markup, section: string, markup: string): void {
  report.insert(report.reach(sectionOf(section), 'ReportItems'), markup);
}
function add(text: string, section: string, what: NewItem, box: Box): Edited {
  const report = open(text);
  const pen = penOf(text);
  const place = placeOf(pen, box);
  const name = pen.name(
    {
      text: 'Textbox1',
      chart: 'Chart1',
      table: 'Table1',
      image: 'Image1',
      line: 'Line1',
      box: 'Rectangle1',
      ellipse: 'Rectangle1',
    }[what.kind],
  );
  const border = tag('Border', {}, said('Color', '#8a919e'), said('Style', 'Solid'), said('Width', '1pt'));
  const made = (): string => {
    switch (what.kind) {
      case 'text':
        return textbox(name, what.text, {}, ...place);
      case 'chart':
        return chartMarkup(pen, name, what.chart, ...place);
      case 'table':
        return tableMarkup(pen, name, what.table, ...place);
      case 'line':
        return tag('Line', { Name: name }, ...place, tag('Style', {}, border));
      case 'image':
        return tag(
          'Image',
          { Name: name },
          ...picture(report, what.source),
          said('Sizing', 'FitProportional'),
          ...place,
          tag('Style', {}),
        );
      case 'box':
        return tag('Rectangle', { Name: name }, tag('ReportItems', {}), ...place, tag('Style', {}, border));
      case 'ellipse':
        throw new Error('A report definition has no ellipses.');
      default:
        return what satisfies never;
    }
  };
  const markup = made();
  holds(report, section, box, pen);
  addMarkup(report, section, markup);
  if (what.kind === 'text') {
    for (const [look, value] of Object.entries(what.look ?? {}) as Array<[LookName, string]>) {
      setLook(report, name, look, value);
    }
  }
  return { text: report.text, keys: [name] };
}
/* where a picture is read from: one that is written as data is kept in the report itself */
function picture(report: Markup, source: string): string[] {
  const data = /^data:(image\/[\w.+-]+);base64,(.*)$/s.exec(source);
  if (!data) {
    return [said('Source', 'External'), said('Value', source)];
  }
  const [, type = 'image/png', bytes = ''] = data;
  if (!/^image\/(?:png|jpeg|gif|bmp|x-png)$/.test(type)) {
    throw new Error('A report definition keeps pictures of the types PNG, JPEG, GIF and BMP.');
  }
  const kept = childrenOf(childOf(report.root, 'EmbeddedImages'), 'EmbeddedImage');
  const same = kept.find(one => saidAt(one, 'ImageData')?.replace(/\s+/g, '') === bytes);
  let name = same && attributeOf(same, 'Name');
  if (!name) {
    const taken = new Set(kept.map(one => attributeOf(one, 'Name')));
    name = 'Picture1';
    for (let at = 2; taken.has(name); at++) {
      name = `Picture${at}`;
    }
    report.insert(
      report.reach(root => root, 'EmbeddedImages'),
      tag('EmbeddedImage', { Name: name }, said('MIMEType', type), said('ImageData', bytes)),
    );
  }
  return [said('Source', 'Embedded'), said('Value', name), said('MIMEType', type)];
}

/* the corner of what holds an item, from the corner of its section */
function cornerOf(report: Markup, key: string): { x: number; y: number } {
  const items = readRdl(report.text).items;
  const within = items.get(items.get(key)?.within ?? '');
  return within ? { x: within.box.x, y: within.box.y } : { x: 0, y: 0 };
}
function placeOne(report: Markup, key: string, to: { readonly box: Box; readonly section: string }, pen: Pen): void {
  const item = readRdl(report.text).items.get(key);
  if (!item || item.fixed) {
    return;
  }
  if (to.section !== item.section) {
    const markup = markupOf(report.text, report.find(named(key)));
    holds(report, to.section, to.box, pen);
    report.remove(named(key));
    addMarkup(report, to.section, markup);
  } else {
    holds(report, to.section, to.box, pen);
  }
  const corner = cornerOf(report, key);
  const element = report.find(named(key));
  const signed = (name: string, size: number): number => ((pointsOf(saidAt(element, name)) ?? 0) < 0 ? -size : size);
  const [width, height] = [signed('Width', to.box.width), signed('Height', to.box.height)];
  const next: ReadonlyArray<readonly [string, number]> = [
    ['Top', Math.max(0, to.box.y - corner.y + (height < 0 ? to.box.height : 0))],
    ['Left', Math.max(0, to.box.x - corner.x + (width < 0 ? to.box.width : 0))],
    ['Height', height],
    ['Width', width],
  ];
  if (element.local === 'Tablix' && Math.abs(to.box.width - item.box.width) > 0.05) {
    /* a table made wider or narrower: each column in the same part of it */
    const by = to.box.width / (item.box.width || 1);
    grownColumns(report, key, by);
  }
  for (const [name, value] of next) {
    if (Math.abs((pointsOf(saidAt(report.find(named(key)), name)) ?? 0) - value) > 0.01) {
      report.setText(named(key), name, pen.length(value));
    }
  }
}
function grownColumns(report: Markup, key: string, by: number): void {
  const unit = penOf(report.text).unit;
  const at = 'TablixBody/TablixColumns';
  childrenOf(under(report.find(named(key)), at), 'TablixColumn').forEach((one, index) => {
    const wide = pointsOf(saidAt(one, 'Width')) ?? 72;
    report.setText(
      root => childrenOf(under(elementNamed(root, key), at), 'TablixColumn')[index],
      'Width',
      lengthOf(wide * by, unit),
    );
  });
}
/* the items that are asked for, without those in another of them and the cells of tables, which go with their table */
function outermost(text: string, keys: readonly string[]): string[] {
  const { items } = readRdl(text);
  const among = new Set(keys);
  const inside = (key: string | undefined): boolean => !!key && (among.has(key) || inside(items.get(key)?.within));
  return [...among].filter(key => {
    const item = items.get(key);
    return item && !item.fixed && !inside(item.within);
  });
}
function remove(text: string, keys: readonly string[]): string {
  const report = open(text);
  for (const key of outermost(text, keys)) {
    const parent: Find = root =>
      allOf(root).find(one => one.local === 'ReportItems' && elementsOf(one).includes(elementNamed(root, key) ?? one));
    const own = parent(report.root);
    /* the last item of a section takes the empty list with it, which the schema does not allow */
    report.remove(own && elementsOf(own).length === 1 ? parent : named(key));
  }
  return report.text;
}
function order(text: string, keys: readonly string[], to: Ordering): string {
  const report = open(text);
  const model = readRdl(text);
  const moving = new Set(outermost(text, keys));
  const [first] = [...moving].flatMap(key => model.items.get(key) ?? []);
  const beside = [...model.items.values()].filter(one => one.section === first?.section && one.within === first.within);
  const all = beside.map(one => one.key);
  const next = moved(all, moving, to);
  next.forEach((key, at) => {
    const now = saidAt(elementNamed(report.root, key), 'ZIndex');
    if (Number(now ?? 0) !== at) {
      report.setText(named(key), 'ZIndex', at ? String(at) : null);
    }
  });
  return report.text;
}
/** Some keys from back to front with those that move brought to an end, or one step on. */
export function moved(all: readonly string[], moving: ReadonlySet<string>, to: Ordering): string[] {
  const own = all.filter(one => moving.has(one));
  const rest = all.filter(one => !moving.has(one));
  if (to === 'front') {
    return [...rest, ...own];
  }
  if (to === 'back') {
    return [...own, ...rest];
  }
  const next = [...all];
  const step = to === 'forward' ? 1 : -1;
  const places = [...next.keys()].filter(at => moving.has(next[at] ?? ''));
  for (const at of step > 0 ? places.reverse() : places) {
    const other = next[at + step];
    if (other !== undefined && !moving.has(other)) {
      next[at + step] = next[at] ?? '';
      next[at] = other;
    }
  }
  return next;
}
const copied = (text: string, keys: readonly string[]): string[] => {
  const { items } = readRdl(text);
  const { root } = readXml(text);
  return outermost(text, keys).flatMap(key => {
    const element = root && elementNamed(root, key);
    const box = items.get(key)?.box;
    if (!element || !box) {
      return [];
    }
    /* from the corner of its section, whatever held it */
    const copy = open(`<Report>${markupOf(text, element)}</Report>`);
    const pen = penOf(text);
    copy.setText(named(attributeOf(element, 'Name') ?? key), 'Top', pen.length(box.y));
    copy.setText(named(attributeOf(element, 'Name') ?? key), 'Left', pen.length(box.x));
    return [copy.text.slice('<Report>'.length, -'</Report>'.length)];
  });
};
function pasted(
  text: string,
  section: string,
  copies: readonly string[],
  by: { readonly x: number; readonly y: number },
): Edited {
  const report = open(text);
  const pen = penOf(text);
  const keys = copies.map(markup => {
    const copy = open(`<Report>${markup}</Report>`);
    const names = (root: XmlElement): XmlElement[] =>
      allOf(root).filter(one => KINDS[one.local] || one.local === 'Group');
    names(copy.root).forEach((one, at) => {
      copy.setAttribute(root => names(root)[at], 'Name', pen.name(attributeOf(one, 'Name') ?? one.local));
    });
    const top: Find = root => elementsOf(root)[0];
    const at = (name: string): number => pointsOf(saidAt(top(copy.root), name)) ?? 0;
    const box = {
      x: Math.max(0, at('Left') + by.x),
      y: Math.max(0, at('Top') + by.y),
      width: Math.abs(at('Width')),
      height: Math.abs(at('Height')),
    };
    copy.setText(top, 'Top', pen.length(box.y));
    copy.setText(top, 'Left', pen.length(box.x));
    copy.setText(top, 'ZIndex', null);
    holds(report, section, box, pen);
    const last =
      (sectionIn(report.root, section) &&
        childrenOf(sectionIn(report.root, section), 'ReportItems').flatMap(elementsOf)) ||
      [];
    const front = Math.max(0, ...last.map(one => Number(saidAt(one, 'ZIndex')) || 0));
    if (front) {
      copy.setText(top, 'ZIndex', String(front + 1));
    }
    addMarkup(report, section, copy.text.slice('<Report>'.length, -'</Report>'.length));
    return attributeOf(top(copy.root) ?? copy.root, 'Name') ?? '';
  });
  return { text: report.text, keys };
}

function set(text: string, keys: readonly string[], change: ItemChange): Edited {
  const report = open(text);
  const { text: words, name, source, ...looks } = change;
  let kept = [...keys];
  for (const key of keys) {
    for (const [look, value] of Object.entries(looks) as Array<[LookName, string | null]>) {
      setLook(report, key, look, value);
    }
    if (words !== undefined) {
      setWords(report, key, words);
    }
    if (source !== undefined) {
      const fresh = picture(report, source);
      for (const one of ['Source', 'Value', 'MIMEType']) {
        report.remove(root => childOf(elementNamed(root, key), one));
      }
      for (const markup of fresh) {
        report.insert(named(key), markup);
      }
    }
  }
  const [only] = keys;
  if (name !== undefined && only !== undefined && name !== only) {
    if (!/^[A-Za-z_]\w*$/.test(name)) {
      throw new Error('The name of an item is made of letters, digits and _, and starts with a letter.');
    }
    if (elementNamed(report.root, name)) {
      throw new Error(`The report has an item "${name}" already.`);
    }
    report.setAttribute(named(only), 'Name', name);
    /* what asks for it by its name goes with it */
    const own = escapedName(only);
    const asks = new RegExp(String.raw`(ReportItems!)${own}(?!\w)|(&quot;|")${own}(?=(?:&quot;|")\s*\))`, 'g');
    const next = report.text.replace(asks, (_, item?: string, quote?: string) => (item ?? quote ?? '') + name);
    if (next !== report.text) {
      report.splice(0, report.text.length, next);
    }
    kept = [name];
  }
  return { text: report.text, keys: kept };
}

/* ---- the page, the sections and the data --------------------------------------------------------------------------------- */

const PAGE: Readonly<Record<keyof PageSize, string>> = {
  width: 'PageWidth',
  height: 'PageHeight',
  left: 'LeftMargin',
  right: 'RightMargin',
  top: 'TopMargin',
  bottom: 'BottomMargin',
};
function page(text: string, change: Partial<PageSize>): string {
  const report = open(text);
  const pen = penOf(text);
  const older = !childOf(partOf(report.root), 'Page') && !!childOf(partOf(report.root), 'PageWidth');
  for (const [name, value] of Object.entries(change) as Array<[keyof PageSize, number]>) {
    if (older) {
      report.setText(partOf, PAGE[name], pen.length(value));
    } else {
      report.setText(partOf, `Page/${PAGE[name]}`, pen.length(value));
    }
  }
  return report.text;
}
function section(text: string, key: string, height: number): string {
  const report = open(text);
  const pen = penOf(text);
  if (height <= 0 && key !== BODY) {
    report.remove(sectionOf(key));
    return report.text;
  }
  if (!sectionIn(report.root, key)) {
    holds(report, key, { x: 0, y: 0, width: 0, height }, pen);
    report.remove(root => childOf(sectionIn(root, key), 'ReportItems'));
  }
  const least = [...readRdl(report.text).items.values()]
    .filter(one => one.section === key && !one.within)
    .reduce((most, one) => Math.max(most, one.box.y + one.box.height), 0);
  report.setText(sectionOf(key), 'Height', pen.length(Math.max(height, least, 1)));
  return report.text;
}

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
        said('DataSourceName', (source && attributeOf(source, 'Name')) || SOURCE),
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
