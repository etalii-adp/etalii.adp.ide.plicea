/* The new shapes the Toolbox offers a drawing: what each is where it is drawn from one place to another, or put down
   with a click, and what it looks like at first. The ready-made ones are paths, so their points can be worked on. */
import type { NewShape } from '../../format/edit';
import type { Box, Point } from '../../format/matrix';
import { said } from '../../format/matrix';
import { readPath, segmentsOf, transformedPath } from '../../format/path';

/* the ready-made shapes, each as the data of a path in a box from 0 to 1 */
export const READY: ReadonlyArray<{ readonly id: string; readonly label: string; readonly d: string }> = [
  { id: 'ready:triangle', label: 'Triangle', d: 'M.5 0L1 1L0 1Z' },
  { id: 'ready:diamond', label: 'Diamond', d: 'M.5 0L1 .5L.5 1L0 .5Z' },
  { id: 'ready:hexagon', label: 'Hexagon', d: 'M.25 0L.75 0L1 .5L.75 1L.25 1L0 .5Z' },
  {
    id: 'ready:star',
    label: 'Star',
    d: 'M.5 0L.618 .363L1 .363L.691 .588L.809 .951L.5 .727L.191 .951L.309 .588L0 .363L.382 .363Z',
  },
  { id: 'ready:arrow', label: 'Arrow', d: 'M0 .3L.6 .3L.6 0L1 .5L.6 1L.6 .7L0 .7Z' },
  {
    id: 'ready:heart',
    label: 'Heart',
    d: 'M.5 1C.2 .72 0 .54 0 .3C0 .12 .13 0 .28 0C.38 0 .46 .06 .5 .15C.54 .06 .62 0 .72 0C.87 0 1 .12 1 .3C1 .54 .8 .72 .5 1Z',
  },
  {
    id: 'ready:bubble',
    label: 'Speech bubble',
    d: 'M.1 0L.9 0C.96 0 1 .05 1 .12L1 .6C1 .67 .96 .72 .9 .72L.45 .72L.2 1L.2 .72L.1 .72C.04 .72 0 .67 0 .6L0 .12C0 .05 .04 0 .1 0Z',
  },
  {
    id: 'ready:cloud',
    label: 'Cloud',
    d: 'M.25 .95C.1 .95 0 .82 0 .67C0 .53 .09 .42 .21 .4C.22 .18 .35 .05 .52 .05C.66 .05 .77 .15 .81 .32C.92 .34 1 .46 1 .62C1 .81 .9 .95 .77 .95Z',
  },
];

/* the ways that are drawn as a box, from one corner to the other */
export const isBoxed = (way: string): boolean =>
  way === 'rect' || way === 'round' || way === 'ellipse' || way.startsWith('ready:');

const INK = '#1e3a8a';
/** What a new shape looks like, for a drawing of this size: lines a two-hundredth of it. */
export function lookOf(way: string, view: Box): Record<string, string> {
  const line = { stroke: INK, 'stroke-width': said(Math.max(view.width, view.height) / 200, 2) };
  if (way === 'text') {
    return { 'font-family': 'sans-serif', fill: INK };
  }
  if (way === 'line' || way === 'path' || way === 'freehand') {
    return { fill: 'none', ...line, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  }
  return { fill: '#93c5fd', ...line };
}
/** The size of a text that is put down on a drawing of this size. */
export const textSizeOf = (view: Box): number => Math.max(view.width, view.height) / 30;

/** The shape of a way that is drawn as a box; a rounded rectangle says its corners with what it looks like. */
export function boxedShape(way: string, box: Box): NewShape {
  const ready = READY.find(one => one.id === way);
  if (ready) {
    const m = { a: box.width, b: 0, c: 0, d: box.height, e: box.x, f: box.y };
    return { what: 'path', segments: transformedPath(segmentsOf(readPath(ready.d).commands), m) };
  }
  return { what: way === 'ellipse' ? 'ellipse' : 'rect', ...box };
}
export const cornersLook = (way: string, box: Box): Record<string, string> =>
  way === 'round' ? { rx: said(Math.min(box.width, box.height) / 6, 2) } : {};

/** The box a way draws where it is put down with a click: a fifth of the drawing, about the place. */
export function clickedBox(way: string, at: Point, view: Box): Box {
  const size = Math.min(view.width, view.height) / 4;
  const width =
    way === 'rect' || way === 'round' || way === 'ready:bubble' || way === 'ready:arrow' ? size * 1.5 : size;
  return { x: at.x - width / 2, y: at.y - size / 2, width, height: size };
}
/** The shape a way of the Toolbox adds about a place: what its double click, its drop and a click put down. */
export function shapeAt(way: string, at: Point, view: Box): { shape: NewShape; look: Record<string, string> } {
  const look = lookOf(way, view);
  const box = clickedBox(way, at, view);
  if (way === 'text') {
    return { shape: { what: 'text', at, text: 'Text', size: textSizeOf(view) }, look };
  }
  if (way === 'line') {
    return {
      shape: { what: 'line', from: { x: box.x, y: at.y }, to: { x: box.x + box.width, y: at.y } },
      look,
    };
  }
  if (way === 'path' || way === 'freehand') {
    const m = { a: box.width, b: 0, c: 0, d: box.height, e: box.x, f: box.y };
    const curve = segmentsOf(readPath('M0 .5C.25 0 .25 0 .5 .5C.75 1 .75 1 1 .5').commands);
    return { shape: { what: 'path', segments: transformedPath(curve, m) }, look };
  }
  return { shape: boxedShape(way, box), look: { ...look, ...cornersLook(way, box) } };
}
/** Where a line drawn from a place ends, upright, level or slanting where that is asked. */
export function straightened(from: Point, to: Point): Point {
  const angle = Math.round(Math.atan2(to.y - from.y, to.x - from.x) / (Math.PI / 4)) * (Math.PI / 4);
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  return { x: from.x + Math.cos(angle) * length, y: from.y + Math.sin(angle) * length };
}
