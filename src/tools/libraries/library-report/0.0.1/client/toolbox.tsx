/* What each entry of a report's Toolbox looks like (toolbox.ts says what it does): the item or the chart, small. */
import type { VNode } from 'preact';
import type { ToolboxGroup } from '../../../../../core/client/common/tool/kit';
import type { ReportFormat } from '../model/format';
import { entriesOf } from './toolbox';

/* filled shapes, and lines; what is filled lighter is a second series */
interface Glyph {
  readonly fill?: string;
  readonly light?: string;
  readonly line?: string;
}
const GLYPHS: Readonly<Record<string, Glyph>> = {
  text: { line: 'M4 5V3.500H14V5M9 3.500V14.500M7 14.500H11' },
  table: { line: 'M2 3.500H16V14.500H2ZM2 7H16M2 10.800H16M7 3.500V14.500' },
  image: { line: 'M2 3.500H16V14.500H2ZM2 12L6.500 8L10 11.500L12 9.500L16 13M12 6.500h.1' },
  line: { line: 'M2 9H16' },
  box: { line: 'M2 4H16V14H2Z' },
  ellipse: { line: 'M2 9A7 5 0 0 1 16 9A7 5 0 0 1 2 9Z' },
  'chart:column': { fill: 'M2 9H5V16H2ZM7 4H10V16H7ZM12 7H15V16H12Z' },
  'chart:column-stacked': {
    fill: 'M2 11H5V16H2ZM7 9H10V16H7ZM12 10H15V16H12Z',
    light: 'M2 7H5V10.300H2ZM7 3H10V8.300H7ZM12 5H15V9.300H12Z',
  },
  'chart:column-full': {
    fill: 'M2 10H5V16H2ZM7 7H10V16H7ZM12 11H15V16H12Z',
    light: 'M2 2H5V9.300H2ZM7 2H10V6.300H7ZM12 2H15V10.300H12Z',
  },
  'chart:bar': { fill: 'M2 2H10V5H2ZM2 7H15V10H2ZM2 12H8V15H2Z' },
  'chart:bar-stacked': {
    fill: 'M2 2H6V5H2ZM2 7H9V10H2ZM2 12H5V15H2Z',
    light: 'M6.700 2H11V5H6.700ZM9.700 7H16V10H9.700ZM5.700 12H9V15H5.700Z',
  },
  'chart:bar-full': {
    fill: 'M2 2H7V5H2ZM2 7H11V10H2ZM2 12H6V15H2Z',
    light: 'M7.700 2H16V5H7.700ZM11.700 7H16V10H11.700ZM6.700 12H16V15H6.700Z',
  },
  'chart:line': { line: 'M2 13L6 7L10 10L16 3' },
  'chart:line-smooth': { line: 'M2 13C5 13 5 6 9 8S13 3 16 3' },
  'chart:line-stepped': { line: 'M2 13H6V8H11V4H16' },
  'chart:time': { line: 'M2 11L6 7L10 9L16 3M2 15H16M4 13.500V16.500M9 13.500V16.500M14 13.500V16.500' },
  'chart:area': { fill: 'M2 12L6 7L10 9L16 4V16H2Z' },
  'chart:area-stacked': { fill: 'M2 14L6 11L10 12L16 10V16H2Z', light: 'M2 10L6 6L10 7L16 3V9L10 11L6 10L2 13Z' },
  'chart:area-full': { fill: 'M2 11L6 8L10 10L16 7V16H2Z', light: 'M2 2H16V6L10 9L6 7L2 10Z' },
  'chart:pie': { fill: 'M8 3A6.500 6.500 0 1 0 14.500 9.500H8Z', light: 'M10 2A6 6 0 0 1 16 8H10Z' },
  'chart:doughnut': { line: 'M9 4.300A4.700 4.700 0 1 0 13.700 9M10.800 4.600A4.700 4.700 0 0 1 13.400 7.200' },
  'chart:funnel': { fill: 'M2 3H16L14 6.500H4ZM4.500 7.500H13.500L11.500 11H6.500ZM7 12H11V16H7Z' },
  'chart:pyramid': { fill: 'M9 2L11 6H7ZM6.500 7H11.500L13.500 11H4.500ZM4 12H14L16 16H2Z' },
  'chart:treemap': { fill: 'M2 2H9V16H2Z', light: 'M10 2H16V8H10ZM10 9H13V16H10ZM14 9H16V16H14Z' },
  'chart:sunburst': {
    fill: 'M9 6A3 3 0 1 0 9 12A3 3 0 1 0 9 6Z',
    line: 'M9 2.500A6.500 6.500 0 0 1 15.500 9M14 13A6.500 6.500 0 0 1 5 14.300M2.600 10A6.500 6.500 0 0 1 6 3.300',
  },
  'chart:scatter': {
    fill: 'M3 11h2.500v2.500H3ZM7 7h2.500v2.500H7ZM11 9h2.500v2.500H11ZM13 3h2.500v2.500H13ZM5 3h2.500v2.500H5Z',
  },
  'chart:bubble': {
    line: 'M3 11A2.500 2.500 0 1 1 8 11A2.500 2.500 0 1 1 3 11ZM8.500 6A3.500 3.500 0 1 1 15.500 6A3.500 3.500 0 1 1 8.500 6ZM12 13.500A1.200 1.200 0 1 1 14.400 13.500A1.200 1.200 0 1 1 12 13.500Z',
  },
  'chart:line-xy': { line: 'M3 13L6 5L11 11L15 4', fill: 'M2 12h2v2H2ZM5 4h2v2H5ZM10 10h2v2h-2ZM14 3h2v2h-2Z' },
  'chart:radar': { line: 'M9 2L16 7L13.500 15H4.500L2 7ZM9 5L12.500 8L11.500 12.500L6.500 11.500L5 7.500Z' },
  'chart:range-column': { fill: 'M2 6H5V12H2ZM7 3H10V9H7ZM12 7H15V15H12Z' },
  'chart:range-area': { fill: 'M2 7L6 4L11 6L16 2V8L11 12L6 9L2 13Z' },
  'chart:stock': { line: 'M4 4V13M4 6H2M4 11H6M10 2V11M10 4H8M10 8H12M15 6V15M15 8H13M15 12H16.500' },
  'chart:candlestick': {
    line: 'M4 3V15M9 2V13M14 5V16',
    fill: 'M2.500 6H5.500V11H2.500ZM7.500 4H10.500V9H7.500ZM12.500 8H15.500V13H12.500Z',
  },
  'chart:gantt': { fill: 'M2 3H8V5.500H2ZM6 7.500H13V10H6ZM10 12H16V14.500H10Z' },
  'chart:gauge': { line: 'M2.500 13A6.500 6.500 0 1 1 15.500 13M9 12.500L12.500 7' },
  'chart:thermometer': { line: 'M2 7H16V11H2Z', fill: 'M2 7H10V11H2Z' },
};
/** The groups of the Toolbox for a format, each entry with its drawing. */
export const toolboxGroups = (format: ReportFormat): readonly ToolboxGroup[] =>
  entriesOf(format).map(({ title, entries }) => ({
    title,
    two: true,
    entries: entries.map(entry => ({ ...entry, drawing: glyph(entry.id) })),
  }));
const glyph = (id: string): VNode => {
  const { fill, light, line } = GLYPHS[id] ?? {};
  return (
    <svg class="rp-entry" width="18" height="18" viewBox="0 0 18 18">
      {light ? <path class="light" d={light} /> : null}
      {fill ? <path class="full" d={fill} /> : null}
      {line ? <path class="line" d={line} /> : null}
    </svg>
  );
};
