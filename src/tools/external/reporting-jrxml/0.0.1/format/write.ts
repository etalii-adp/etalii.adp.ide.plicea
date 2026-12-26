/* A JasperReports report changed: each change is a few splices in its text, in the form the report is written in, so
   whatever Plicea does not know of it stays as Jaspersoft Studio or another program wrote it. What a report measures of
   its rows is a variable it declares: one that is asked for by the name Plicea gives it is declared with the change. */
import {
  attributeOf,
  childOf,
  childrenOf,
  csvOf,
  Markup,
  markupOf,
  moved,
  readDate,
  saidAt,
  tag,
  under,
  valueOf,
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
  type ValueKind,
  titled as titledName,
} from '../../../../libraries/library-report/0.0.1/public';
import { applied, elementsOf, readXml, textOf, type XmlElement } from '../../../../libraries/library-xml/0.0.1/public';
import { byDay, typeFor } from './charts';
import { ABOUT, groupsIn, HEADED, heldBy, MAIN, queryIn, READER, SAMPLE, subsIn, typeOfClass } from './data';
import {
  bandOf,
  chartPaths,
  chartTypeOf,
  componentOf,
  dataForm,
  formOf,
  imagePath,
  kindOf,
  numberIn,
  penPath,
  propertiesOf,
  slotIn,
  slotOf,
  STYLE_PROPERTY,
  textPath,
  type Form,
  type Slot,
} from './dialect';
import { isExpression, javaIn, MEASURED, quoted, splitOf, written } from './expression';
import { newUuid, uuidOf } from '../disk/values';
import {
  cellMarkup,
  cellsFor,
  chartMarkup,
  COMPONENTS,
  columnMarkup,
  dataMarkup,
  floats,
  groupCell,
  hexOf,
  imageMarkup,
  java,
  joined,
  legendOf,
  pictureJava,
  placed,
  plotMarkup,
  radarMarkup,
  rangesMarkup,
  seriesColours,
  seriesJava,
  seriesMarkup,
  shapeMarkup,
  sideOf,
  tableMarkup,
  textMarkup,
} from './markup';
import { columnsOf, elementNamed, itemsOf, readJrxml, scopesIn, seriesIn, textIn, textOfCell } from './read';

const VISIBLE = ['reportElement', 'box', 'graphicElement', 'textElement'];
const REPORT = [
  'property',
  'propertyExpression',
  'import',
  'template',
  'reportFont',
  'style',
  'subDataset',
  'dataset',
  'scriptlet',
  'parameter',
  'queryString',
  'query',
  'field',
  'sortField',
  'variable',
  'filterExpression',
  'group',
  'background',
  'title',
  'pageHeader',
  'columnHeader',
  'detail',
  'columnFooter',
  'pageFooter',
  'lastPageFooter',
  'summary',
  'noData',
];
const AXES = [
  'domainAxisMinValueExpression',
  'domainAxisMaxValueExpression',
  'rangeAxisMinValueExpression',
  'rangeAxisMaxValueExpression',
];
const axes = (across: string, up: string): string[] => [
  'plot',
  'itemLabel',
  `${across}LabelExpression`,
  `${across}Format`,
  `${up}LabelExpression`,
  `${up}Format`,
  ...AXES,
];
const CATEGORY = axes('categoryAxis', 'valueAxis');
const PRICES = axes('timeAxis', 'valueAxis');
const PLANE = axes('xAxis', 'yAxis');
const ORDERS: Readonly<Record<string, readonly string[]>> = {
  jasperReport: REPORT,
  subDataset: REPORT,
  parameter: ['property', 'parameterDescription', 'description', 'defaultValueExpression'],
  reportElement: ['property', 'propertyExpression', 'printWhenExpression'],
  element: ['property', 'propertyExpression', 'printWhenExpression'],
  staticText: [...VISIBLE, 'text'],
  textField: [...VISIBLE, 'textFieldExpression', 'patternExpression'],
  image: [...VISIBLE, 'imageExpression'],
  textElement: ['font', 'paragraph'],
  graphicElement: ['pen'],
  box: ['pen', 'topPen', 'leftPen', 'bottomPen', 'rightPen'],
  chart: ['reportElement', 'box', 'chartTitle', 'chartSubtitle', 'chartLegend', 'anchorNameExpression'],
  chartTitle: ['font', 'titleExpression'],
  chartSubtitle: ['font', 'subtitleExpression'],
  dataset: ['incrementWhenExpression', 'datasetRun'],
  barPlot: CATEGORY,
  bar3DPlot: CATEGORY,
  linePlot: CATEGORY,
  areaPlot: CATEGORY,
  scatterPlot: PLANE,
  bubblePlot: PLANE,
  timeSeriesPlot: PRICES,
  highLowPlot: PRICES,
  candlestickPlot: PRICES,
  meterPlot: ['plot', 'tickLabelFont', 'valueDisplay', 'dataRange', 'meterInterval'],
  thermometerPlot: ['plot', 'valueDisplay', 'dataRange', 'lowRange', 'mediumRange', 'highRange'],
  plot: ['seriesColor'],
  dataRange: ['lowExpression', 'highExpression'],
};
const open = (text: string): Markup => new Markup(text, ORDERS);
const top: Find = root => root;
const named =
  (key: string): Find =>
  root =>
    elementNamed(root, key);
const bandAt =
  (key: string): Find =>
  root =>
    bandOf(root, key);
const formIn = (report: Markup): Form => formOf(report.root);

/* ---- small steps --------------------------------------------------------------------------------------------------------- */

function setSlot(report: Markup, find: Find, [path, name]: Slot, value: string | null): void {
  if (value === null) {
    const holder: Find = root => (path ? under(find(root), path) : find(root));
    if (holder(report.root)) {
      report.setAttribute(holder, name, null);
    }
    return;
  }
  report.setAttribute(path ? report.reach(find, path) : find, name, value);
}
const setItem = (report: Markup, key: string, name: string, value: string | null): void => {
  setSlot(report, named(key), slotOf(report.find(named(key)), name), value);
};
/* an expression at a path under an item: what is said, as Java; nothing said takes it away */
function setJava(report: Markup, find: Find, path: string, said: string, number = false): void {
  report.setText(find, path, said ? written(said, number) : null, true);
}
/* the band of a section, made where the report has none */
function sectionMade(report: Markup, key: string, height: number): void {
  if (bandOf(report.root, key)) {
    return;
  }
  const [name = ''] = key.split(':');
  if (name.startsWith('group')) {
    throw new Error('The report has no such group any more.');
  }
  const high = { height: Math.round(height), splitType: 'Stretch' };
  if (childOf(report.root, name)) {
    report.insert(root => childOf(root, name), tag('band', high));
  } else {
    report.insert(top, formIn(report) === 7 && name !== 'detail' ? tag(name, high) : tag(name, {}, tag('band', high)));
  }
}
function holds(report: Markup, section: string, box: Box): void {
  const high = Math.ceil(box.y + box.height);
  sectionMade(report, section, Math.max(high, 20));
  const band = bandOf(report.root, section);
  if (band && (Number(attributeOf(band, 'height')) || 0) < high) {
    report.setAttribute(bandAt(section), 'height', String(high));
  }
}
/* a data set beside the report's own, which a table goes through: the rows of the report itself are taken over in one */
function subOf(report: Markup, name: string): string {
  if (name && name !== MAIN) {
    return name;
  }
  const { root } = report;
  const same = subsIn(root).find(one => attributeOf(one, 'name') === 'Rows');
  if (!same) {
    const parts = elementsOf(root).filter(one =>
      ['parameter', 'queryString', 'query', 'field', 'sortField', 'filterExpression'].includes(one.local),
    );
    const settings = childrenOf(root, 'property').filter(one =>
      /^(?:net\.sf\.jasperreports\.(?:csv|json|xml|xpath)\.|plicea\.rows)/.test(attributeOf(one, 'name') ?? ''),
    );
    report.insert(
      top,
      tag(
        formIn(report) === 7 ? 'dataset' : 'subDataset',
        { name: 'Rows', uuid: newUuid() },
        ...[...settings, ...parts].map(one => markupOf(report.text, one)),
      ),
    );
  }
  return 'Rows';
}

/* ---- what is measured ------------------------------------------------------------------------------------------------------ */

const ASKED = new RegExp(String.raw`\$V\{(\w+)_(${Object.keys(MEASURED).join('|')})\}`, 'g');
const isJava = (element: XmlElement): boolean => /expression$/i.test(element.local) && !elementsOf(element).length;
const everyOf = (element: XmlElement): XmlElement[] => [element, ...elementsOf(element).flatMap(everyOf)];
/** Declares the variables that are asked for by the names Plicea gives them, each in the data set it is asked in. */
function declared(report: Markup): string {
  const { root } = report;
  const scopes = scopesIn(root);
  const wanted = new Map<string, readonly [scope: string, field: string, measure: string]>();
  for (const element of everyOf(root).filter(isJava)) {
    const scope = scopes.get(element) ?? MAIN;
    for (const [, field = '', measure = ''] of textOf(element).matchAll(ASKED)) {
      wanted.set(`${scope}/${field}/${measure}`, [scope, field, measure]);
    }
  }
  const seven = formIn(report) === 7;
  for (const [scope, field, measure] of wanted.values()) {
    const held: Find = at => heldBy(at, scope);
    const own = held(report.root);
    const from = childrenOf(own, 'field').find(one => attributeOf(one, 'name') === field);
    const name = `${field}_${measure}`;
    if (!from || childrenOf(own, 'variable').some(one => attributeOf(one, 'name') === name)) {
      continue;
    }
    const type = measure.endsWith('Count')
      ? 'java.lang.Integer'
      : measure === 'Sum' || measure === 'Average'
        ? 'java.lang.Double'
        : (attributeOf(from, 'class') ?? 'java.lang.String');
    report.insert(
      held,
      tag(
        'variable',
        { name, class: type, calculation: measure },
        java(seven ? 'expression' : 'variableExpression', `$F{${field}}`),
      ),
    );
  }
  return report.text;
}
/* the sections that stand below the rows, where what is measured has come to all of it */
const BELOW = /^(?:summary|lastPageFooter|groupFooter|noData)/;

/* ---- what an item looks like and says ---------------------------------------------------------------------------------------- */

const IN_ITEM: Readonly<Partial<Record<LookName, string>>> = {
  font: 'font',
  size: 'size',
  bold: 'bold',
  italic: 'italic',
  underline: 'underline',
  colour: 'forecolor',
  fill: 'backcolor',
  align: 'align',
  valign: 'valign',
  format: 'pattern',
};
function setLook(report: Markup, key: string, look: LookName, asked: string | null): void {
  const element = report.find(named(key));
  const kind = kindOf(element) ?? '';
  const value = asked || null;
  if (look === 'lineColour' || look === 'lineWidth') {
    if (kind === 'table' || kind === 'spiderChart' || kind === 'component') {
      throw new Error('JasperReports draws no line around a table or a radar: put it on a rectangle.');
    }
    if (value !== null && isExpression(value)) {
      throw new Error('The line of an item is a fixed colour and width in a JasperReports report.');
    }
    const path = penPath(element);
    setSlot(
      report,
      named(key),
      [path, look === 'lineColour' ? 'lineColor' : 'lineWidth'],
      value && look === 'lineColour' ? hexOf(value) : value,
    );
    const pen = under(report.find(named(key)), path);
    if (value && look === 'lineColour' && pen && attributeOf(pen, 'lineWidth') === undefined) {
      setSlot(report, named(key), [path, 'lineWidth'], '1.0');
    }
    return;
  }
  const slot = IN_ITEM[look] ?? '';
  const property = STYLE_PROPERTY[look] ?? '';
  const by: Find = root => {
    const own = elementNamed(root, key);
    return (
      own && childrenOf(propertiesOf(own), 'propertyExpression').find(one => attributeOf(one, 'name') === property)
    );
  };
  report.remove(by);
  if (look === 'format' && kind !== 'textField') {
    return;
  }
  const fills = look === 'fill';
  if (value !== null && isExpression(value)) {
    setItem(report, key, slot, null);
    report.insert(
      root => {
        const own = elementNamed(root, key);
        return own && propertiesOf(own);
      },
      tag('propertyExpression', { name: property }, `<![CDATA[${javaIn(value)}]]>`),
    );
    if (fills) {
      setItem(report, key, 'mode', 'Opaque');
    }
    return;
  }
  const isColour = look === 'colour' || fills;
  setItem(
    report,
    key,
    slot,
    value === null ? null : isColour ? hexOf(value) : look === 'align' || look === 'valign' ? sideOf(value) : value,
  );
  if (fills) {
    setItem(
      report,
      key,
      'mode',
      value === null ? (['rectangle', 'ellipse'].includes(kind) ? 'Transparent' : null) : 'Opaque',
    );
  }
}
/* what a field has that a fixed text does not */
const OF_FIELD = [
  'textAdjust',
  'isStretchWithOverflow',
  'pattern',
  'isBlankWhenNull',
  'blankWhenNull',
  'evaluationTime',
  'evaluationGroup',
];
function renamed(report: Markup, find: Find, name: string): void {
  const element = report.find(find);
  if (element.close) {
    report.splice(element.close.start, element.close.end, `</${name}>`);
  }
  const start = element.tag.start + 1;
  report.splice(start, start + element.name.length, name);
}
function setWords(report: Markup, key: string, words: string): void {
  const find = named(key);
  const element = report.find(find);
  const kind = kindOf(element);
  if (kind !== 'staticText' && kind !== 'textField') {
    return;
  }
  const asked = isExpression(words) ? 'textField' : 'staticText';
  const plain =
    kind === 'staticText' ||
    asked === 'textField' ||
    (elementsOf(element).every(one => [...VISIBLE, 'textFieldExpression', 'expression'].includes(one.local)) &&
      element.attributes.every(one => element.local === 'element' || OF_FIELD.includes(one.name)));
  const next = plain ? asked : kind;
  if (next !== kind) {
    const seven = element.local === 'element';
    const own: Find = root => {
      const now = elementNamed(root, key);
      return now && elementsOf(now).find(one => ['text', 'expression', 'textFieldExpression'].includes(one.local));
    };
    if (own(report.root)) {
      renamed(report, own, next === 'staticText' ? 'text' : seven ? 'expression' : 'textFieldExpression');
    }
    if (next === 'staticText') {
      for (const one of OF_FIELD) {
        report.setAttribute(find, one, null);
      }
    }
    if (seven) {
      report.setAttribute(find, 'kind', next);
    } else {
      renamed(report, find, next);
    }
    if (next === 'textField') {
      report.setAttribute(find, 'textAdjust', 'StretchHeight');
      report.setAttribute(find, seven ? 'blankWhenNull' : 'isBlankWhenNull', 'true');
    }
  }
  report.setText(
    find,
    textPath(report.find(find)),
    next === 'textField' ? (isExpression(words) ? javaIn(words) : quoted(words)) : words,
    true,
  );
  timed(report, key, words);
}
/* a number is written as people read one: without a pattern JasperReports writes 120 as 120.0 */
function patterned(report: Markup, isNew: (key: string) => boolean): void {
  const scopes = scopesIn(report.root);
  const all = itemsOf(report.root).filter(one => isNew(one.key) || (one.within !== undefined && isNew(one.within)));
  for (const { key, element } of all) {
    if (
      kindOf(element) !== 'textField' ||
      slotIn(element, 'pattern') !== undefined ||
      saidAt(element, 'patternExpression')
    ) {
      continue;
    }
    const split = splitOf(textIn(element));
    const field =
      split &&
      childrenOf(heldBy(report.root, scopes.get(element) ?? MAIN), 'field').find(
        one => attributeOf(one, 'name') === split.field,
      );
    const isNumber = field && typeOfClass(attributeOf(field, 'class')) === 'number';
    if (split && (isNumber || split.measure.endsWith('Count'))) {
      setItem(
        report,
        key,
        'pattern',
        /year|(?:^|_)id$|[a-z]Id$/i.test(split.field) && !split.measure ? '0' : '#,##0.###',
      );
    }
  }
}
/* what is measured over all rows is filled in at the end, wherever on the report it stands */
function timed(report: Markup, key: string, words: string): void {
  const item = itemsOf(report.root).find(one => one.key === key);
  const now = item && slotIn(item.element, 'evaluationTime');
  if (item && !item.fixed && !now && !BELOW.test(item.section) && isExpression(words) && words.search(ASKED) >= 0) {
    setItem(report, key, 'evaluationTime', 'Report');
  }
}
function set(text: string, keys: readonly string[], change: ItemChange): Edited {
  const report = open(text);
  const { text: words, name, source, ...looks } = change;
  for (const key of keys) {
    if (words !== undefined) {
      setWords(report, key, words);
      patterned(report, one => one === key);
    }
    for (const [look, value] of Object.entries(looks) as Array<[LookName, string | null]>) {
      setLook(report, key, look, value);
    }
    if (source !== undefined) {
      report.setText(named(key), imagePath(report.find(named(key))), pictureJava(source), true);
    }
  }
  const [only] = keys;
  if (name !== undefined && only !== undefined) {
    if (itemsOf(report.root).some(one => one.key !== only && slotIn(one.element, 'key') === name)) {
      throw new Error(`The report has an item "${name}" already.`);
    }
    setItem(report, only, 'key', name || null);
  }
  return { text: declared(report), keys };
}

/* ---- charts ------------------------------------------------------------------------------------------------------------------- */

/* how fine the dates of a chart are: a time is told apart to the minute, a day to the day */
function periodOf(text: string, chart: ChartSaid): string {
  const said = chart.series[0]?.values.x ?? '';
  const field = /^\s*\$F\{([^{}]+)\}\s*$/.exec(said)?.[1];
  const sheet = readJrxml(text).data.find(one => one.name === chart.data)?.sheet;
  const at = sheet?.fields.findIndex(one => one.name === field) ?? -1;
  const isDay = sheet?.rows.every(row => {
    const date = readDate(row[at] ?? '');
    return !date || date.getTime() % 86_400_000 === 0;
  });
  return at >= 0 && isDay === false ? 'Minute' : 'Day';
}
const LABELLED = ['pie', 'bar', 'stackedBar', 'bar3D', 'stackedBar3D', 'pie3D'];
const isDial = (type: string): boolean => type === 'meter' || type === 'thermometer';
/* what a chart says around its plot: its titles, its legend, its scale, each only where it is asked */
function titled(report: Markup, key: string, chart: ChartSaid, has: (of: keyof ChartSaid) => boolean): void {
  const find = named(key);
  const element = report.find(find);
  const type = chartTypeOf(element);
  const paths = chartPaths(element, type);
  if (has('title')) {
    setJava(report, find, paths.title, chart.title);
  }
  if (has('subtitle')) {
    const path = element.local === 'element' ? 'subtitleExpression' : 'chart/chartSubtitle/subtitleExpression';
    setJava(report, find, path, chart.subtitle ?? '');
  }
  if (has('legend')) {
    setSlot(report, find, paths.legendShown, String(chart.legend !== 'none'));
    if (chart.legend !== 'none') {
      setSlot(report, find, paths.legendPlace, legendOf(chart));
    }
  }
  if (isDial(type)) {
    if (has('min')) {
      setJava(report, find, `${paths.plot}/dataRange/lowExpression`, chart.min || '0', true);
    }
    if (has('max')) {
      setJava(report, find, `${paths.plot}/dataRange/highExpression`, chart.max || '100', true);
    }
    if (has('format')) {
      setSlot(report, find, [`${paths.plot}/valueDisplay`, 'mask'], chart.format || '#,##0.###');
    }
    return;
  }
  if (has('labels')) {
    if (LABELLED.includes(type)) {
      setSlot(report, find, paths.labels, String(chart.labels));
    } else if (chart.labels) {
      throw new Error('JasperReports writes amounts in bars, columns and pies only.');
    }
  }
  if (type === 'pie' || type === 'pie3D') {
    return;
  }
  if (has('categoryTitle')) {
    setJava(report, find, paths.acrossTitle, chart.categoryTitle);
  }
  if (has('valueTitle')) {
    setJava(report, find, paths.upTitle, chart.valueTitle);
  }
  if (has('min')) {
    setJava(report, find, paths.min, chart.min, true);
  }
  if (has('max')) {
    setJava(report, find, paths.max, chart.max, true);
  }
  if (has('format')) {
    setSlot(report, find, paths.upFormat, chart.format || null);
  }
}
/* the children of an element with some names, taken away and written anew */
function anew(report: Markup, parent: Find, names: readonly string[], markup: readonly string[]): void {
  const old: Find = root => {
    const found = parent(root);
    return found && elementsOf(found).find(one => names.includes(one.local));
  };
  while (old(report.root)) {
    report.remove(old);
  }
  for (const one of markup) {
    report.insert(parent, one);
  }
}
/* a chart whose category is a field of dates, with the day of it as its category */
function dayed(text: string, chart: ChartSaid): ChartSaid {
  const split = splitOf(chart.category);
  const data = readJrxml(text).data.find(one => one.name === (chart.data || MAIN));
  return split && !split.measure && data?.fields.find(one => one.name === split.field)?.type === 'date'
    ? { ...chart, category: byDay(chart.kind, chart.category) }
    : chart;
}
function chart(text: string, key: string, change: Partial<ChartSaid>): string {
  const report = open(text);
  const now = readJrxml(text).items.get(key)?.chart;
  if (!now) {
    throw new Error(`"${key}" is no chart of the report.`);
  }
  let next: ChartSaid = { ...now, ...change };
  if (now.group && change.group === '' && !change.series) {
    /* what the group split is one series again, by the name of what it shows */
    next = {
      ...next,
      series: next.series.map(one => {
        const field = splitOf(one.values.value ?? '')?.field;
        return field ? { ...one, name: titledName(field) } : one;
      }),
    };
  }
  next = dayed(text, next);
  const find = named(key);
  const element = report.find(find);
  const type = chartTypeOf(element);
  const form = formIn(report);
  const has = (of: keyof ChartSaid): boolean => change[of] !== undefined;
  const isRadar = now.kind === 'radar';
  const [own] = typeFor(next.kind);
  const all = (): boolean => true;
  if (own === 'gantt' && [change.min, change.max].some(one => one && !Number.isNaN(Number(one)))) {
    throw new Error('The scale of a plan is one of dates: a number is no end of it.');
  }
  if (isRadar && own === 'radar' && (change.palette?.length || change.series?.some(one => one.colour))) {
    throw new Error('JasperReports gives a radar colours of its own.');
  }
  if (isRadar && own === 'radar') {
    report.replace(root => componentOf(elementNamed(root, key) ?? root), radarMarkup(form, next));
    return declared(report);
  }
  if (isRadar || own === 'radar') {
    /* a radar is another element than a chart: it stands where the chart stood, with the same id */
    const [path] = slotOf(element, 'x');
    const from = path ? under(element, path) : element;
    const place = Object.fromEntries(
      (from?.attributes ?? [])
        .filter(one => !['kind', 'chartType'].includes(one.name))
        .map(one => [one.name, one.value]),
    );
    const said = [
      'x',
      'y',
      'width',
      'height',
      'uuid',
      'key',
      'positionType',
      'style',
      'mode',
      'backcolor',
      'forecolor',
    ];
    report.replace(
      find,
      chartMarkup(
        form,
        next,
        Object.fromEntries(Object.entries(place).filter(([name]) => said.includes(name))),
        periodOf(text, next),
      ),
    );
    if (own !== 'radar') {
      titled(report, key, next, all);
    }
    return declared(report);
  }
  const is3D = `${own}3D` === type;
  if (now.kind !== next.kind && own !== type && !is3D) {
    /* another type: its titles and what is around it stay, its data and its plot are those of the new one */
    const paths = chartPaths(element, type);
    report.remove(root => under(elementNamed(root, key), paths.plot));
    const kept = dataForm(own) === dataForm(type) && !has('series') && !has('group') && !has('category');
    const data: Find = root => under(elementNamed(root, key), paths.data);
    if (!kept) {
      report.replace(data, dataMarkup(form, own, next, periodOf(text, next)));
    }
    if (form === 7) {
      report.setAttribute(find, 'chartType', own);
    } else {
      renamed(report, find, `${own}Chart`);
    }
    report.insert(find, plotMarkup(form, own, next));
    titled(report, key, next, of =>
      of === 'labels'
        ? (next.labels || own === 'pie') && LABELLED.includes(own)
        : has(of) || !['title', 'subtitle', 'legend'].includes(of),
    );
  } else {
    const paths = chartPaths(element, type);
    const data: Find = root => under(elementNamed(root, key), paths.data);
    if (has('kind')) {
      const [, orientation] = typeFor(next.kind);
      setSlot(report, find, [paths.colours, 'orientation'], orientation ?? null);
    }
    if (has('series') || has('group') || has('category')) {
      const dataIs = dataForm(type, form);
      const count = Math.max(1, next.series.length);
      const before = seriesIn(element).length;
      for (let at = 0; at < Math.min(count, before); at++) {
        for (const [name, said] of seriesJava(dataIs, next, at)) {
          const series: Find = root => seriesIn(elementNamed(root, key) ?? root)[at];
          if (saidAt(series(report.root), name) !== said) {
            report.setText(series, name, said, true);
          }
        }
      }
      for (let at = count; at < before && dataIs.series; at++) {
        report.remove(root => seriesIn(elementNamed(root, key) ?? root)[count]);
      }
      for (let at = before; at < count && dataIs.series; at++) {
        report.insert(data, seriesMarkup(form, dataIs, next, at));
      }
      if (dataIs.seven === 'timeSeries' && has('series')) {
        report.setAttribute(data, 'timePeriod', periodOf(text, next));
      }
    }
    if (!isDial(type) && (has('palette') || next.series.some((one, at) => one.colour !== now.series[at]?.colour))) {
      anew(report, report.reach(find, paths.colours), ['seriesColor'], seriesColours(form, next));
    } else if (isDial(type) && has('ranges')) {
      anew(
        report,
        root => under(elementNamed(root, key), paths.plot),
        ['meterInterval', 'interval', 'lowRange', 'mediumRange', 'highRange'],
        rangesMarkup(form, next),
      );
    }
    if (type === 'thermometer' && next.series[0]?.colour) {
      setSlot(report, find, [paths.plot, 'mercuryColor'], hexOf(next.series[0].colour));
    }
    titled(report, key, next, has);
  }
  if (has('data')) {
    const paths = chartPaths(report.find(find));
    const isMain = !next.data || next.data === MAIN;
    if (isMain) {
      report.remove(root =>
        under(elementNamed(root, key), form === 7 ? paths.run : paths.run.replace(/\/datasetRun$/, '')),
      );
    } else {
      const holder = report.reach(find, paths.run.replace(/\/datasetRun$/, ''));
      if (!childOf(holder(report.root), 'datasetRun')) {
        report.insert(holder, tag('datasetRun', { subDataset: next.data }), root => {
          const first = holder(root);
          return form === 7 && first ? elementsOf(first)[0] : undefined;
        });
      }
      report.setAttribute(root => childOf(holder(root), 'datasetRun'), 'subDataset', next.data);
    }
    setItem(report, key, 'evaluationTime', isMain ? 'Report' : null);
  }
  return declared(report);
}

/* ---- tables ------------------------------------------------------------------------------------------------------------------- */

/* a cell as it is written, with other words, another format, another side or another width, and else as it is */
function redone(
  form: Form,
  markup: string,
  change: { text?: string; format?: string | null; align?: string | null; width?: number; anew?: boolean },
): string {
  /* what the file says of its prefixes stands around the cell, not on it */
  const said = markup.split('<').map(one => /^[\w.-]+(?=:)/.exec(one)?.[0]);
  const prefixes = [...new Set(said)]
    .filter(Boolean)
    .map(prefix => ` xmlns:${prefix}="${COMPONENTS}"`)
    .join('');
  const start =
    form === 7
      ? `<jasperReport${prefixes}><title height="1">`
      : `<jasperReport xmlns="jasperreports"${prefixes}><title><band height="1">`;
  const end = form === 7 ? '</title></jasperReport>' : '</band></title></jasperReport>';
  /* its items are found in a frame that stands for the cell */
  const cell = open(`${start}${markup}${end}`);
  const inside = (root: XmlElement): XmlElement | undefined => elementsOf(bandOf(root, 'title') ?? root)[0];
  const item: Find = root => textOfCell(inside(root));
  if (!item(cell.root)) {
    return markup;
  }
  const uuid = newUuid();
  setSlot(cell, item, slotOf(cell.find(item), 'uuid'), uuid);
  /* the steps of an item work by its key: the cell's own stands in the band by itself while they do */
  const lone = open(`${start}${markupOf(cell.text, cell.find(item))}${end}`);
  if (change.text !== undefined) {
    setWords(lone, uuid, change.text);
  }
  if (change.format !== undefined) {
    setLook(lone, uuid, 'format', change.format);
  }
  if (change.align !== undefined) {
    setLook(lone, uuid, 'align', change.align);
  }
  if (change.width !== undefined) {
    const own = lone.find(named(uuid));
    const [x, wide] = [numberIn(own, 'x'), numberIn(own, 'width')];
    const room = Math.max(1, change.width - 2 * x);
    setItem(lone, uuid, 'width', String(Math.round(wide === room ? wide : Math.max(1, room))));
  }
  setItem(lone, uuid, 'evaluationTime', null);
  cell.replace(item, markupOf(lone.text, lone.find(named(uuid))));
  return cell.text.slice(start.length, -end.length);
}
const NEW_GROUP = 'By';
/* the group of a data set that gathers by an expression, made where it has none, with its rows in that order */
function groupFor(report: Markup, data: string, by: string): string {
  const held: Find = root => heldBy(root, data);
  const said = written(by);
  const all = groupsIn(report.find(held));
  const same = all.find(one => one.by === said);
  if (same) {
    return same.name;
  }
  let name = NEW_GROUP;
  for (let at = 2; all.some(one => one.name === name); at++) {
    name = `${NEW_GROUP}${at}`;
  }
  report.insert(held, tag('group', { name }, java(formIn(report) === 7 ? 'expression' : 'groupExpression', said)));
  const field = /^\$F\{([^{}]+)\}$/.exec(said)?.[1];
  if (field && !childrenOf(held(report.root), 'sortField').some(one => attributeOf(one, 'name') === field)) {
    report.insert(held, tag('sortField', { name: field }), root => childrenOf(held(root), 'sortField')[0]);
  }
  return name;
}
function table(text: string, key: string, change: Partial<TableSaid>): string {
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

function add(text: string, section: string, what: NewItem, box: Box): Edited {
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
    for (const [look, value] of Object.entries(what.look ?? {}) as Array<[LookName, string]>) {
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
function placeOne(report: Markup, key: string, to: { readonly box: Box; readonly section: string }): void {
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
function remove(text: string, keys: readonly string[]): string {
  const report = open(text);
  /* from the last on, so that one that is found by its place is still there */
  const all = outermost(report.root, keys).sort((a, b) => b.element.span.start - a.element.span.start);
  for (const { key } of all) {
    report.remove(named(key));
  }
  return report.text;
}
function order(text: string, keys: readonly string[], to: Ordering): string {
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
const copied = (text: string, keys: readonly string[]): string[] => {
  const { root } = readXml(text);
  return (root ? outermost(root, keys) : []).map(({ key, box }) => {
    /* from the corner of its section, whatever held it */
    const copy = open(text);
    setItem(copy, key, 'x', String(Math.round(box.x)));
    setItem(copy, key, 'y', String(Math.round(box.y)));
    return markupOf(copy.text, copy.find(named(key)));
  });
};
function pasted(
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
  for (const [name, value] of Object.entries(change) as Array<[keyof PageSize, number]>) {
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
