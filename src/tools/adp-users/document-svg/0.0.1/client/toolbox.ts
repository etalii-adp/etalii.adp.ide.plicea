/* What the Toolbox offers an SVG drawing, as drawing programs do: Select, Points (the points of a path), and what is
   drawn: rectangles, ellipses, lines, paths, freehand lines, texts and pictures, with some ready-made shapes. Each is
   chosen by its key and drawn by a drag or put down with a click; a double click on an entry puts it in the middle. */
import { SELECT, type ToolboxEntry, type ToolboxGroup } from '../../../../../core/client/portal/tool/kit';
import { READY } from './drawing/primitives';

export const POINTS = 'points';

/* the ways to work that are not drawn with */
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
        hint: 'Click an element to select it, Shift-click to add to the selection, drag over the empty page to select with a frame, and drag what is selected to move it; its handles resize and turn it. Double-click a group to work in it, or a text to type in it',
      },
      {
        id: POINTS,
        label: 'Points',
        icon: 'line-angled',
        colour: 'muted',
        key: 'N',
        hint: 'Click a path, a line or a polygon to see its points, and drag a point or a handle of a curve. Double-click a point to take it away, and the outline to add one',
      },
    ],
  },
];

/* an entry that is drawn on the page, before its drawing is added */
export type Entry = Omit<ToolboxEntry, 'drawing'> & { readonly d?: string };
const DRAWN = 'Drag to draw it, with Shift held for equal sides, or click to put one down';
export const ENTRIES: ReadonlyArray<{ title: string; folded?: boolean; entries: readonly Entry[] }> = [
  {
    title: 'Shapes',
    entries: [
      { id: 'rect', label: 'Rectangle', key: 'R', hint: DRAWN },
      { id: 'round', label: 'Rounded', key: 'U', hint: DRAWN },
      { id: 'ellipse', label: 'Ellipse', key: 'E', hint: DRAWN },
      {
        id: 'line',
        label: 'Line',
        key: 'L',
        hint: 'Drag to draw it, with Shift held for a level, upright or slanting one',
      },
      {
        id: 'path',
        label: 'Path',
        key: 'P',
        hint: 'Click for each corner, or drag from it to curve; click the first point to close the path, and double-click or press Enter to end it',
      },
      { id: 'freehand', label: 'Freehand line', key: 'F', hint: 'Draw as with a pencil; the line is smoothed' },
      { id: 'text', label: 'Text', key: 'T', hint: 'Click where the text starts, and type' },
      { id: 'image', label: 'Picture', key: 'I', hint: 'Click where the picture goes, and choose its file' },
    ].map(entry => ({ ...entry, draws: entry.id === 'path' ? ('places' as const) : ('place' as const) })),
  },
  {
    title: 'Ready-made',
    folded: true,
    entries: READY.map(({ id, label, d }) => ({ id, label, d, hint: DRAWN, draws: 'place' as const })),
  },
];
/** Whether a way of the Toolbox draws something new. */
export const drawsNew = (way: string | undefined): way is string =>
  ENTRIES.some(group => group.entries.some(entry => entry.id === way));

/* a ready-made shape, from its box of 1 to one of 14 */
export const large = (d: string): string =>
  d.replace(/\d*\.?\d+/g, number => String(Math.round(Number(number) * 140) / 10));
