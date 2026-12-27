/* What the Toolbox offers a report: Select, the texts, tables, pictures and shapes, and every kind of chart its format
   can write, by what a chart is for. Each is drawn on the report by a drag, put down with a click, or added below what
   is there with a double click. */
import { SELECT, type ToolboxEntry, type ToolboxGroup } from '../../../../../core/client/common/tool/kit';
import { CHART_KINDS, kindSaid, type ChartKind } from '../chart/kinds';
import type { ReportFormat } from '../model/format';

export const WAYS: readonly ToolboxGroup[] = [
  {
    title: 'Tools',
    two: true,
    entries: [
      {
        id: SELECT,
        label: 'Select',
        icon: 'cursor',
        colour: 'muted',
        key: 'V',
        hint: 'Click something on the report to select it, Shift-click to add to the selection, drag over the empty page to select with a frame, and drag what is selected to move it. Click a table twice to select a cell of it, and double-click a text to type in it',
      },
    ],
  },
];
export const IMAGE = 'image';
const DRAWN = 'Drag on the report to draw it, or click to put it down';
/* an entry before its drawing is added */
export type Entry = Omit<ToolboxEntry, 'drawing'>;
const own = (id: string, label: string, key: string, hint = DRAWN): Entry => ({ id, label, key, hint, draws: 'place' });
/** The entries of a format, by their groups. */
export function entriesOf(format: ReportFormat): ReadonlyArray<{ title: string; entries: readonly Entry[] }> {
  const groups = [
    ...new Set(CHART_KINDS.filter(kind => format.charts.includes(kind)).map(kind => kindSaid(kind).group)),
  ];
  return [
    {
      title: 'Report',
      entries: [
        own('text', 'Text', 'T'),
        own(
          'table',
          'Table',
          'B',
          'Drag on the report to draw a table of the fields of its data, or click to put it down',
        ),
        own(IMAGE, 'Picture', 'I', 'Drag or click where the picture goes, and choose its file'),
        own('line', 'Line', 'L'),
        own('box', 'Rectangle', 'R'),
        ...(format.ellipses ? [own('ellipse', 'Ellipse', 'E')] : []),
      ],
    },
    ...groups.map(title => ({
      title,
      entries: CHART_KINDS.filter(kind => format.charts.includes(kind) && kindSaid(kind).group === title).map(
        (kind): Entry => ({
          id: `chart:${kind}`,
          label: kindSaid(kind).label,
          hint: `${kindSaid(kind).about} ${DRAWN}`,
          draws: 'place',
        }),
      ),
    })),
  ];
}
/** The kind of chart an entry puts down. */
export const chartIn = (entry: string): ChartKind | undefined =>
  entry.startsWith('chart:') ? (entry.slice('chart:'.length) as ChartKind) : undefined;
/** Whether a way of the Toolbox puts something new on the report. */
export const drawsNew = (way: string | undefined): way is string => !!way && way !== SELECT;
