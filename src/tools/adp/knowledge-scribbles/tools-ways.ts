/* The ways to work on a drawing, as the Toolbox offers them, and what is chosen for what is drawn next: the way, and
   for each pen the stroke type, the size and the colour it draws with. What is chosen is of the window: it is in no
   file, and a window that is loaded again has the pen. */
import type { ToolboxGroup } from '../../../ide/toolbox.tsx';
import { PENS, SIZES, type ScribblesPen } from './tools-document';
import { allowed, type Look } from './tools-operations';

/* the way in which nothing is drawn: what is clicked is marked */
export const SELECT = 'select';
export type Way = typeof SELECT | ScribblesPen;
export const isPen = (way: string): way is ScribblesPen => (PENS as readonly string[]).includes(way);

/* the ways as the Toolbox shows them, with the key that chooses one where it has one */
export const WAYS: readonly ToolboxGroup[] = [
  {
    title: 'Draw',
    entries: [
      {
        id: SELECT,
        label: 'Select',
        icon: 'cursor',
        colour: 'muted',
        key: 'V',
        hint: 'Click an object to select it, drag it to move it, and drag with Shift held to select with a frame',
      },
      { id: 'pen', label: 'Pen', icon: 'pen', colour: 'orange', key: 'P' },
      { id: 'pencil', label: 'Pencil', icon: 'pencil', colour: 'orange' },
      { id: 'brush', label: 'Brush', icon: 'brush', colour: 'orange' },
      { id: 'marker', label: 'Marker', icon: 'marker', colour: 'orange' },
      { id: 'highlighter', label: 'Highlighter', icon: 'highlighter', colour: 'orange' },
    ],
  },
];
/* the way a key chooses while the surface has the focus, by the key in lower case */
export const WAY_KEYS: Readonly<Record<string, Way>> = { v: SELECT, p: 'pen' };
/* what a way is called */
export const wayName = (way: Way): string => WAYS[0].entries.find(entry => entry.id === way)?.label ?? way;
export const wayIcon = (way: Way): string => WAYS[0].entries.find(entry => entry.id === way)?.icon ?? '';

/* how a pen draws next: everything of a look but which pen, and but a fill, which a line has none of */
type Drawing = Required<Omit<Look, 'pen' | 'fill'>>;
/* what a window has chosen: the way, and how each pen draws */
export interface Chosen {
  way: Way;
  looks: Record<ScribblesPen, Drawing>;
}
/* what a window has before anything is chosen in it: the pen, and each pen as it is first picked up */
export const unchosen = (): Chosen => ({
  way: 'pen',
  looks: {
    pen: { dash: 'solid', size: 2, colour: 'ink' },
    pencil: { dash: 'solid', size: 2, colour: 'ink' },
    brush: { dash: 'solid', size: 4, colour: 'ink' },
    marker: { dash: 'solid', size: 4, colour: 'blue' },
    highlighter: { dash: 'solid', size: 6, colour: 'yellow' },
  },
});
/* what this window has chosen */
export const chosen = unchosen();

/* another way is chosen; answers whether it is another one than was */
export function chooseWay(of: Chosen, way: string): boolean {
  if (way === of.way || (way !== SELECT && !isPen(way))) return false;
  of.way = way;
  return true;
}
/* how a pen draws: which pen, and the look of its line */
export type PenLook = Required<Omit<Look, 'fill'>>;
export const lookOf = (of: Chosen, pen: ScribblesPen): PenLook => ({ pen, ...of.looks[pen] });
/* A pen draws otherwise from here on: only what is said changes, and only to what a file may hold. Answers whether it
   draws otherwise than it did. */
export function setLookOf(of: Chosen, pen: ScribblesPen, look: Omit<Look, 'pen'>): boolean {
  const { pen: _, fill: _none, ...to } = allowed(look);
  const was = of.looks[pen];
  const is = { ...was, ...to };
  if (is.dash === was.dash && is.size === was.size && is.colour === was.colour) return false;
  of.looks[pen] = is;
  return true;
}
/* a pen draws a size wider (1) or narrower (-1), of the sizes that are offered; answers whether there was one */
export function sized(of: Chosen, pen: ScribblesPen, by: 1 | -1): boolean {
  const { size } = of.looks[pen];
  const next = by > 0 ? SIZES.find(one => one > size) : [...SIZES].reverse().find(one => one < size);
  return next !== undefined && setLookOf(of, pen, { size: next });
}
