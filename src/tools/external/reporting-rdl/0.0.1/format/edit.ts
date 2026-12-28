/* What every change of an RDL file is made with: the order of elements, finding a part, its place and its look. */
import {
  type Box,
  type Find,
  type LookName,
  Markup,
  allOf,
  attributeOf,
  childOf,
  childrenOf,
  said,
  saidAt,
  tag,
  under,
} from '../../../../libraries/library-report/0.0.1/public';
import { elementNamed } from './reading/read-rdl';
import { BODY, HEADER, KINDS, pageOf, partOf, sectionIn } from './reading/read-items';
import type { Pen } from './writing/markup';
import { type XmlElement, readXml } from '../../../../libraries/library-xml/0.0.1/public';
import { lengthOf, pointsOf, unitOf } from './units';
import { isExpression } from './expression';
import { nonEmpty } from '../../../../../core/platform/present';

export const PLACE = ['Top', 'Left', 'Height', 'Width', 'ZIndex'];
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
export const open = (text: string): Markup => new Markup(text, ORDERS);
/** What the name of an item that has an id of Plicea starts with. */
export const ID = 'id_';
export const named =
  (key: string): Find =>
  root =>
    elementNamed(root, key);
export const sectionOf =
  (key: string): Find =>
  root =>
    sectionIn(root, key);

/* the names that are taken in a report: those of its items and its groups */
export function penOf(text: string): Pen & { readonly unit: string } {
  const { root } = readXml(text);
  const all = root ? allOf(root) : [];
  const taken = new Set(
    all
      .filter(one => KINDS[one.local] !== undefined || one.local === 'Group')
      .map(one => attributeOf(one, 'Name') ?? ''),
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
export const placeOf = (pen: Pen, box: Box): string[] => [
  said('Top', pen.length(box.y)),
  said('Left', pen.length(box.x)),
  said('Height', pen.length(box.height)),
  said('Width', pen.length(box.width)),
];
/* a section as high and as wide as holds a box, made where the report has none */
export function holds(report: Markup, section: string, box: Box, pen: Pen): void {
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
    return nonEmpty(value) ?? null;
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
export function partsOfText(report: Markup, key: string, of: 'run' | 'paragraph'): Find[] {
  const found = (root: XmlElement): XmlElement[] => {
    const all = childrenOf(childOf(elementNamed(root, key), 'Paragraphs'), 'Paragraph');
    return of === 'paragraph' ? all : all.flatMap(one => childrenOf(childOf(one, 'TextRuns'), 'TextRun'));
  };
  return found(report.root).map((_, at) => root => found(root)[at]);
}
/* Sets one property of the look of an item. */
export function setLook(report: Markup, key: string, look: LookName, asked: string | null): void {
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
