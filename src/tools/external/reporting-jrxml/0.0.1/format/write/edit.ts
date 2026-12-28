/* What every change of a JRXML file is made with: the order of elements, finding a part and making a section. */
import {
  type Box,
  type Find,
  Markup,
  attributeOf,
  childOf,
  childrenOf,
  markupOf,
  tag,
  under,
} from '../../../../../libraries/library-report/0.0.1/public';
import { elementNamed } from '../reading/read-items';
import { bandOf } from '../reading/dialect';
import { type Form, type Slot, formOf, slotOf } from '../reading/dialect-items';
import { written } from '../expression';
import { MAIN, subsIn } from '../reading/data';
import { elementsOf } from '../../../../../libraries/library-xml/0.0.1/public';
import { newUuid } from '../../disk/values';

export const VISIBLE = ['reportElement', 'box', 'graphicElement', 'textElement'];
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
export const open = (text: string): Markup => new Markup(text, ORDERS);
export const top: Find = root => root;
export const named =
  (key: string): Find =>
  root =>
    elementNamed(root, key);
export const bandAt =
  (key: string): Find =>
  root =>
    bandOf(root, key);
export const formIn = (report: Markup): Form => formOf(report.root);

/* ---- small steps --------------------------------------------------------------------------------------------------------- */

/* Sets the attribute a slot names on an element, or on the one at its path under it, which is made where it is not
   there; null takes the attribute away. */
export function setSlot(report: Markup, find: Find, [path, name]: Slot, value: string | null): void {
  if (value === null) {
    const holder: Find = root => (path ? under(find(root), path) : find(root));
    if (holder(report.root)) {
      report.setAttribute(holder, name, null);
    }
    return;
  }
  report.setAttribute(path ? report.reach(find, path) : find, name, value);
}
export const setItem = (report: Markup, key: string, name: string, value: string | null): void => {
  setSlot(report, named(key), slotOf(report.find(named(key)), name), value);
};
/* an expression at a path under an item: what is said, as Java; nothing said takes it away */
export function setJava(report: Markup, find: Find, path: string, said: string, number = false): void {
  report.setText(find, path, said ? written(said, number) : null, true);
}
/* the band of a section, made where the report has none */
export function sectionMade(report: Markup, key: string, height: number): void {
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
/* Makes a section high enough for a box in it. */
export function holds(report: Markup, section: string, box: Box): void {
  const high = Math.ceil(box.y + box.height);
  sectionMade(report, section, Math.max(high, 20));
  const band = bandOf(report.root, section);
  if (band && (Number(attributeOf(band, 'height')) || 0) < high) {
    report.setAttribute(bandAt(section), 'height', String(high));
  }
}
/* a data set beside the report's own, which a table goes through: the rows of the report itself are taken over in one */
export function subOf(report: Markup, name: string): string {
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
