/* Where the two forms of JRXML keep what every item has: its kind, its place and its look. */
import { type XmlElement, elementsOf, textOf } from '../../../../../libraries/library-xml/0.0.1/public';
import {
  type Item,
  type LookName,
  attributeOf,
  childOf,
  childrenOf,
  saidAt,
  under,
} from '../../../../../libraries/library-report/0.0.1/public';

export type Form = 6 | 7;
/** The way a report is written: version 6 has a namespace, or a document type before it. */
export const formOf = (root: XmlElement): Form =>
  root.attributes.some(one => one.name.startsWith('xmlns') && one.value.includes('jasperreports')) ||
  elementsOf(root).some(
    one =>
      ['queryString', 'subDataset'].includes(one.local) ||
      !!childOf(one, 'band')?.children.some(
        child => child.kind === 'element' && child.local !== 'element' && child.local !== 'printWhenExpression',
      ),
  )
    ? 6
    : 7;

/* what a chart is written as in each form, by the kind version 7 gives it */
export const CHART_ELEMENTS: Readonly<Record<string, string>> = {
  pieChart: 'pie',
  pie3DChart: 'pie3D',
  barChart: 'bar',
  bar3DChart: 'bar3D',
  stackedBarChart: 'stackedBar',
  stackedBar3DChart: 'stackedBar3D',
  lineChart: 'line',
  areaChart: 'area',
  stackedAreaChart: 'stackedArea',
  xyAreaChart: 'xyArea',
  xyBarChart: 'xyBar',
  xyLineChart: 'xyLine',
  scatterChart: 'scatter',
  bubbleChart: 'bubble',
  timeSeriesChart: 'timeSeries',
  highLowChart: 'highLow',
  candlestickChart: 'candlestick',
  ganttChart: 'gantt',
  meterChart: 'meter',
  thermometerChart: 'thermometer',
  multiAxisChart: 'multiAxis',
};
/* the elements that are something on a report, and what each is called */
export const KINDS: Readonly<Record<string, readonly [kind: Item['kind'], what: string]>> = {
  staticText: ['text', 'Text'],
  textField: ['text', 'Text'],
  chart: ['chart', 'Chart'],
  spiderChart: ['chart', 'Chart'],
  table: ['table', 'Table'],
  image: ['image', 'Picture'],
  line: ['line', 'Line'],
  rectangle: ['box', 'Rectangle'],
  frame: ['box', 'Frame'],
  ellipse: ['ellipse', 'Ellipse'],
  break: ['other', 'Break'],
  subreport: ['other', 'Report in the report'],
  crosstab: ['other', 'Crosstab'],
  generic: ['other', 'Item of another program'],
  component: ['other', 'Component'],
};
/** What an item is, by the name version 7 gives it; undefined for an element that is no item. */
export function kindOf(element: XmlElement): string | undefined {
  const { local } = element;
  if (local === 'element') {
    const kind = attributeOf(element, 'kind') ?? '';
    const part = kind === 'component' ? (attributeOf(childOf(element, 'component') ?? element, 'kind') ?? '') : kind;
    return KINDS[part] ? part : kind === 'component' ? 'component' : 'generic';
  }
  if (local === 'componentElement') {
    const part = componentOf(element)?.local ?? '';
    return part === 'table' || part === 'spiderChart' ? part : 'component';
  }
  return CHART_ELEMENTS[local]
    ? 'chart'
    : local === 'genericElement'
      ? 'generic'
      : !['chart', 'component', 'table', 'spiderChart'].includes(local) && KINDS[local]
        ? local
        : undefined;
}
/** The table, the radar or another component an item holds. */
export const componentOf = (element: XmlElement): XmlElement | undefined =>
  element.local === 'element'
    ? childOf(element, 'component')
    : elementsOf(element).find(one => !['reportElement', 'property', 'propertyExpression'].includes(one.local));
/** The type of a chart, by the name version 7 gives it. */
export const chartTypeOf = (element: XmlElement): string =>
  element.local === 'element' ? (attributeOf(element, 'chartType') ?? 'bar') : (CHART_ELEMENTS[element.local] ?? 'bar');

/** The items in a section, a frame or a cell, from back to front, those of a group of them among the others. */
export const itemsIn = (holder: XmlElement | undefined): XmlElement[] =>
  holder
    ? elementsOf(holder).flatMap(one =>
        one.local === 'elementGroup' || (one.local === 'element' && attributeOf(one, 'kind') === 'elementGroup')
          ? itemsIn(one)
          : kindOf(one)
            ? [one]
            : [],
      )
    : [];

/* where something of an item stands: the path of the element that holds it, and the attribute */
export type Slot = readonly [path: string, attribute: string];
/* the place, the name and the colours of an item */
const PLACED: readonly string[] = [
  'x',
  'y',
  'width',
  'height',
  'uuid',
  'key',
  'style',
  'mode',
  'forecolor',
  'backcolor',
  'positionType',
  'stretchType',
];
/* the rest: where version 6 has it, and the attribute of version 7 */
const SLOTS: Readonly<Record<string, readonly [path: string, six: string, seven: string]>> = {
  font: ['textElement/font', 'fontName', 'fontName'],
  size: ['textElement/font', 'size', 'fontSize'],
  bold: ['textElement/font', 'isBold', 'bold'],
  italic: ['textElement/font', 'isItalic', 'italic'],
  underline: ['textElement/font', 'isUnderline', 'underline'],
  align: ['textElement', 'textAlignment', 'hTextAlign'],
  valign: ['textElement', 'verticalAlignment', 'vTextAlign'],
  pattern: ['', 'pattern', 'pattern'],
  blankWhenNull: ['', 'isBlankWhenNull', 'blankWhenNull'],
  grows: ['', 'textAdjust', 'textAdjust'],
  evaluationTime: ['', 'evaluationTime', 'evaluationTime'],
  evaluationGroup: ['', 'evaluationGroup', 'evaluationGroup'],
  repeated: ['reportElement', 'isPrintRepeatedValues', 'printRepeatedValues'],
  direction: ['', 'direction', 'direction'],
  scaleImage: ['', 'scaleImage', 'scaleImage'],
};
/** Where something of an item stands in the way its report is written. */
export function slotOf(element: XmlElement, name: string): Slot {
  const six = element.local !== 'element';
  if (PLACED.includes(name)) {
    return [six ? (CHART_ELEMENTS[element.local] ? 'chart/reportElement' : 'reportElement') : '', name];
  }
  const [path = '', old = name, own = name] = SLOTS[name] ?? [];
  /* the evaluation time of a chart stands in its chart, that of a radar in the component */
  const holder = name.startsWith('evaluation')
    ? CHART_ELEMENTS[element.local]
      ? 'chart'
      : element.local === 'componentElement'
        ? (componentOf(element)?.local ?? '')
        : ''
    : path;
  return six
    ? [holder, old]
    : [kindOf(element) === 'spiderChart' && name.startsWith('evaluation') ? 'component' : '', own];
}
/** What an item says of something, as it is written. */
export function slotIn(element: XmlElement, name: string): string | undefined {
  const [path, attribute] = slotOf(element, name);
  const holder = path ? under(element, path) : element;
  const found = holder && attributeOf(holder, attribute);
  if (found === undefined && name === 'grows' && attributeOf(element, 'isStretchWithOverflow') === 'true') {
    return 'StretchHeight';
  }
  return found;
}
export const numberIn = (element: XmlElement, name: string): number => Number(slotIn(element, name)) || 0;
/** The pen the outline of a shape is drawn with, or the box around anything else. */
export const penPath = (element: XmlElement): string => {
  const kind = kindOf(element);
  const shape = kind === 'line' || kind === 'rectangle' || kind === 'ellipse';
  return shape
    ? element.local === 'element'
      ? 'pen'
      : 'graphicElement/pen'
    : CHART_ELEMENTS[element.local]
      ? 'chart/box/pen'
      : 'box/pen';
};
/* the names both forms give the looks, and the property that sets one by an expression */
export const STYLE_PROPERTY: Readonly<Partial<Record<LookName, string>>> = {
  font: 'net.sf.jasperreports.style.fontName',
  size: 'net.sf.jasperreports.style.fontSize',
  bold: 'net.sf.jasperreports.style.isBold',
  italic: 'net.sf.jasperreports.style.isItalic',
  underline: 'net.sf.jasperreports.style.isUnderline',
  colour: 'net.sf.jasperreports.style.forecolor',
  fill: 'net.sf.jasperreports.style.backcolor',
  align: 'net.sf.jasperreports.style.hTextAlign',
  valign: 'net.sf.jasperreports.style.vTextAlign',
  format: 'net.sf.jasperreports.style.pattern',
};
/** The elements that hold the properties of an item. */
export const propertiesOf = (element: XmlElement): XmlElement =>
  element.local === 'element' ? element : (under(element, slotOf(element, 'x')[0]) ?? element);
/** The expression an item sets a look by, where it has one. */
export const lookBy = (element: XmlElement, look: LookName): string | undefined => {
  const name = STYLE_PROPERTY[look];
  const found = childrenOf(propertiesOf(element), 'propertyExpression').find(one => attributeOf(one, 'name') === name);
  return found && textOf(found).trim();
};

/** What a text says: its words, or its expression. */
export const textPath = (element: XmlElement): string =>
  kindOf(element) === 'staticText' ? 'text' : element.local === 'element' ? 'expression' : 'textFieldExpression';
export const imagePath = (element: XmlElement): string =>
  element.local === 'element' ? 'expression' : 'imageExpression';
/** When an item is printed. */
export const printWhen = (element: XmlElement): string | undefined =>
  saidAt(propertiesOf(element), 'printWhenExpression');
