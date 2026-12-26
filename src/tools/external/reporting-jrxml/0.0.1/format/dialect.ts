/* The two ways a JasperReports report is written: with the schema it had up to version 6, where what an item looks like
   stands in elements of its own (reportElement, textElement, font), and as version 7 writes it, where every item is an
   <element> with a kind and everything it is stands in its attributes. What Plicea reads and changes of a report is
   asked for by one name here, and answered for the way the report is written. */
import {
  attributeOf,
  childOf,
  childrenOf,
  saidAt,
  under,
  type Item,
  type LookName,
} from '../../../../libraries/library-report/0.0.1/public';
import { elementsOf, textOf, type XmlElement } from '../../../../libraries/library-xml/0.0.1/public';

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

/* ---- charts ------------------------------------------------------------------------------------------------------------ */

/* the names a chart's axes have, by its type */
const AXES: Readonly<Record<string, readonly [across: string, up: string]>> = {
  timeSeries: ['timeAxis', 'valueAxis'],
  highLow: ['timeAxis', 'valueAxis'],
  candlestick: ['timeAxis', 'valueAxis'],
  scatter: ['xAxis', 'yAxis'],
  bubble: ['xAxis', 'yAxis'],
};
export const PLOTS: Readonly<Record<string, string>> = {
  pie: 'piePlot',
  pie3D: 'pie3DPlot',
  bar: 'barPlot',
  bar3D: 'bar3DPlot',
  stackedBar: 'barPlot',
  stackedBar3D: 'bar3DPlot',
  line: 'linePlot',
  area: 'areaPlot',
  stackedArea: 'areaPlot',
  xyArea: 'areaPlot',
  xyBar: 'barPlot',
  xyLine: 'linePlot',
  scatter: 'scatterPlot',
  bubble: 'bubblePlot',
  timeSeries: 'timeSeriesPlot',
  highLow: 'highLowPlot',
  candlestick: 'candlestickPlot',
  gantt: 'barPlot',
  meter: 'meterPlot',
  thermometer: 'thermometerPlot',
  multiAxis: 'multiAxisPlot',
};
/* what the data of a chart is called, and its series, and what stands in each of these */
export interface DataForm {
  readonly six: string;
  readonly seven: string;
  /* what version 6 calls a series; empty where the values stand in the data itself */
  readonly series: string;
  /* the expression that names a series, the one that names a category, and the one of each value */
  readonly name?: string;
  readonly category?: string;
  readonly values: Readonly<Record<string, string>>;
}
const CATEGORY: DataForm = {
  six: 'categoryDataset',
  seven: 'category',
  series: 'categorySeries',
  name: 'seriesExpression',
  category: 'categoryExpression',
  values: { value: 'valueExpression' },
};
const XY: DataForm = {
  six: 'xyDataset',
  seven: 'xy',
  series: 'xySeries',
  name: 'seriesExpression',
  values: { x: 'xValueExpression', value: 'yValueExpression' },
};
const PARTS: DataForm = {
  six: 'pieDataset',
  seven: 'pie',
  series: 'pieSeries',
  category: 'keyExpression',
  values: { value: 'valueExpression' },
};
const PRICES: DataForm = {
  six: 'highLowDataset',
  seven: 'highLow',
  series: '',
  name: 'seriesExpression',
  category: 'dateExpression',
  values: { high: 'highExpression', low: 'lowExpression', open: 'openExpression', close: 'closeExpression' },
};
const VALUE: DataForm = { six: 'valueDataset', seven: 'value', series: '', values: { value: 'valueExpression' } };
const DATA: Readonly<Record<string, DataForm>> = {
  pie: PARTS,
  pie3D: PARTS,
  scatter: XY,
  xyLine: XY,
  xyArea: XY,
  xyBar: XY,
  bubble: {
    six: 'xyzDataset',
    seven: 'xyz',
    series: 'xyzSeries',
    name: 'seriesExpression',
    values: { x: 'xValueExpression', value: 'yValueExpression', size: 'zValueExpression' },
  },
  timeSeries: {
    six: 'timeSeriesDataset',
    seven: 'timeSeries',
    series: 'timeSeries',
    name: 'seriesExpression',
    values: { x: 'timePeriodExpression', value: 'valueExpression' },
  },
  highLow: PRICES,
  candlestick: PRICES,
  gantt: {
    six: 'ganttDataset',
    seven: 'gantt',
    series: 'ganttSeries',
    name: 'seriesExpression',
    category: 'taskExpression',
    values: { start: 'startDateExpression', end: 'endDateExpression' },
  },
  meter: VALUE,
  thermometer: VALUE,
};
/** The form the data of a type of chart has. */
export function dataForm(type: string, form: Form = 6): DataForm {
  const found = DATA[type] ?? CATEGORY;
  return form === 6
    ? found
    : {
        ...found,
        values: Object.fromEntries(Object.entries(found.values).map(([slot, name]) => [slot, inSeven(name)])),
      };
}
/* version 7 writes a name that starts with one small letter on as small: xvalueExpression, yaxisLabelExpression */
const inSeven = (name: string): string =>
  name.replace(/^([xyz])([AV])/, (_, axis: string, next: string) => axis + next.toLowerCase());
/* where the parts of a chart stand, as paths from its item */
export interface ChartPaths {
  readonly title: string;
  readonly legendShown: Slot;
  readonly legendPlace: Slot;
  readonly data: string;
  readonly run: string;
  /* the name a series has in the data; empty where there is only one, in the data itself */
  readonly series: string;
  readonly plot: string;
  /* where the colours of the series stand, and the attributes of the order and the way it lies */
  readonly colours: string;
  readonly colourOrder: string;
  readonly acrossTitle: string;
  readonly upTitle: string;
  readonly acrossFormat: Slot;
  readonly upFormat: Slot;
  readonly min: string;
  readonly max: string;
  readonly labels: Slot;
}
/** Where the parts of a chart stand. */
export function chartPaths(element: XmlElement, type = chartTypeOf(element)): ChartPaths {
  const radar = kindOf(element) === 'spiderChart';
  const [across, up] = AXES[type] ?? ['categoryAxis', 'valueAxis'];
  const form = dataForm(type);
  const seven = element.local === 'element';
  const holder = radar ? (seven ? 'component' : (componentOf(element)?.local ?? 'spiderChart')) : '';
  const at = (path: string): string => [holder, path].filter(Boolean).join('/');
  if (seven) {
    const plot = at('plot');
    const head = radar ? at('chartSettings') : '';
    return {
      title: [head, 'titleExpression'].filter(Boolean).join('/'),
      legendShown: [head, 'showLegend'],
      legendPlace: [head, 'legendPosition'],
      data: at('dataset'),
      run: at('dataset/datasetRun'),
      series: form.series ? 'series' : '',
      plot,
      colours: plot,
      colourOrder: 'order',
      acrossTitle: `${plot}/${inSeven(across)}LabelExpression`,
      upTitle: `${plot}/${inSeven(up)}LabelExpression`,
      acrossFormat: [plot, `${inSeven(across)}TickLabelMask`],
      upFormat: [plot, `${inSeven(up)}TickLabelMask`],
      min: `${plot}/rangeAxisMinValueExpression`,
      max: `${plot}/rangeAxisMaxValueExpression`,
      labels: [plot, 'showLabels'],
    };
  }
  const head = radar ? at('chartSettings') : 'chart';
  const plot = radar ? at('spiderPlot') : (PLOTS[type] ?? 'barPlot');
  const data = radar ? at('spiderDataset') : form.six;
  return {
    title: `${head}/chartTitle/titleExpression`,
    legendShown: [head, 'isShowLegend'],
    legendPlace: [`${head}/chartLegend`, 'position'],
    data,
    run: `${data}/dataset/datasetRun`,
    series: form.series,
    plot,
    colours: `${plot}/plot`,
    colourOrder: 'seriesOrder',
    acrossTitle: `${plot}/${across}LabelExpression`,
    upTitle: `${plot}/${up}LabelExpression`,
    acrossFormat: [`${plot}/${across}Format/axisFormat`, 'tickLabelMask'],
    upFormat: [`${plot}/${up}Format/axisFormat`, 'tickLabelMask'],
    min: `${plot}/rangeAxisMinValueExpression`,
    max: `${plot}/rangeAxisMaxValueExpression`,
    labels: [plot, 'isShowLabels'],
  };
}
/** An attribute at a path under an element. */
export function attributeAt(element: XmlElement, [path, name]: Slot): string | undefined {
  const holder = path ? under(element, path) : element;
  return holder && attributeOf(holder, name);
}

/* ---- the sections --------------------------------------------------------------------------------------------------------- */

/* the sections of a report from the top to the bottom, and whether one that is missing is offered */
export const SECTIONS: ReadonlyArray<readonly [key: string, label: string, offered: boolean]> = [
  ['background', 'Background', false],
  ['title', 'Title', true],
  ['pageHeader', 'Page header', true],
  ['columnHeader', 'Column header', false],
  ['groupHeader', 'Header of', false],
  ['detail', 'Each row', true],
  ['groupFooter', 'Footer of', false],
  ['columnFooter', 'Column footer', false],
  ['pageFooter', 'Page footer', true],
  ['lastPageFooter', 'Footer of the last page', false],
  ['summary', 'Summary', true],
  ['noData', 'Without data', false],
];
/** The element that holds the items of a section: its band, or the section itself as version 7 writes it. */
export function bandOf(root: XmlElement, key: string): XmlElement | undefined {
  const [name = '', of = ''] = key.split(':');
  const nth = (holder: XmlElement | undefined, at: string): XmlElement | undefined =>
    childrenOf(holder, 'band')[Number(at) || 0];
  if (name === 'detail') {
    return nth(childOf(root, 'detail'), of);
  }
  if (name === 'groupHeader' || name === 'groupFooter') {
    const [group = '', at = ''] = of.split('/');
    return nth(
      childOf(
        childrenOf(root, 'group').find(one => attributeOf(one, 'name') === group),
        name,
      ),
      at,
    );
  }
  const section = childOf(root, name);
  return section && (childOf(section, 'band') ?? (formOf(root) === 7 ? section : undefined));
}
/** The keys of the sections a report has, each with what it is called. */
export function bandsIn(root: XmlElement): Array<{ key: string; label: string; offered?: true }> {
  const groups = childrenOf(root, 'group');
  return SECTIONS.flatMap(([name, label, offered]) => {
    if (name === 'detail') {
      const bands = childrenOf(childOf(root, 'detail'), 'band');
      return bands.length
        ? bands.map((_, at) => ({
            key: at ? `detail:${at}` : 'detail',
            label: at ? `${label}, part ${at + 1}` : label,
          }))
        : [{ key: name, label, offered: true as const }];
    }
    if (name === 'groupHeader' || name === 'groupFooter') {
      const own = groups.flatMap(group => {
        const title = attributeOf(group, 'name') ?? '';
        return childrenOf(childOf(group, name), 'band').map((_, at) => ({
          key: `${name}:${title}${at ? `/${at}` : ''}`,
          label: `${label} ${title}${at ? `, part ${at + 1}` : ''}`,
        }));
      });
      /* the footers close the groups from the inside out */
      return name === 'groupFooter' ? own.reverse() : own;
    }
    const band = bandOf(root, name);
    return band ? [{ key: name, label }] : offered ? [{ key: name, label, offered: true as const }] : [];
  });
}
