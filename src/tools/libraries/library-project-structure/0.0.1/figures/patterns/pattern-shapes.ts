/* The shapes the sketch of a design pattern is drawn with. */
import type { Form, Side } from '../../../../../adp-users/knowledge-scribbles/0.0.1/public';
import type { Figure, FigureAnchor } from '../../definition';

const SIZE = { width: 150, height: 110 } as const;
/* how much more a length takes down than across, for the same length on the card as it is dropped */
const DOWN = SIZE.width / SIZE.height;

export const box = (
  x: number,
  y: number,
  width: number,
  height: number,
  paint: 'fill' | 'line' | 'none' = 'fill',
): Form => ({
  is: 'rect',
  x,
  y,
  width,
  height,
  round: 0.12,
  paint,
});
export const dot = (cx: number, cy: number, r: number, paint: 'fill' | 'line' | 'none' = 'fill'): Form => ({
  is: 'ellipse',
  cx,
  cy,
  rx: r,
  ry: r * DOWN,
  paint,
});
export const line = (x1: number, y1: number, x2: number, y2: number): Form => ({ is: 'line', x1, y1, x2, y2 });
export const path = (d: string): Form => ({ is: 'path', d, paint: 'none' });
/* the head of an arrow at a place, turned the way the arrow goes */
export function head(x: number, y: number, angle: number): Form {
  const at = (turn: number, far: number): number[] => [
    Math.round((x + far * Math.cos(angle + turn)) * 100) / 100,
    Math.round((y + far * Math.sin(angle + turn) * DOWN) * 100) / 100,
  ];
  return { is: 'polygon', points: [x, y, ...at(Math.PI - 0.45, 5), ...at(Math.PI + 0.45, 5)], paint: 'line' };
}
export const arrow = (x1: number, y1: number, x2: number, y2: number): Form[] => [
  line(x1, y1, x2, y2),
  head(x2, y2, Math.atan2((y2 - y1) / DOWN, x2 - x1)),
];

/* an anchor at a place of the edge, in hundredths of the card */
export const role = (id: string, leaves: Side, along: number, means: string): FigureAnchor => ({
  id,
  leaves,
  x: leaves === 'left' ? 0 : leaves === 'right' ? 1 : along / 100,
  y: leaves === 'top' ? 0 : leaves === 'bottom' ? 1 : along / 100,
  means,
});
/* the four sides, each with what an arrow there means where the pattern says so */
type Sides = Partial<Record<Side, string>>;
const sided = (means: Sides, others: readonly FigureAnchor[]): FigureAnchor[] => [
  ...(
    [
      ['top', 0.5, 0],
      ['right', 1, 0.5],
      ['bottom', 0.5, 1],
      ['left', 0, 0.5],
    ] as const
  ).map(([side, x, y]) => ({ id: side, x, y, leaves: side, ...(means[side] ? { means: means[side] } : {}) })),
  ...others,
];

const pattern =
  (family: string) =>
  (
    id: string,
    name: string,
    about: string,
    forms: readonly Form[],
    sides: Sides,
    roles: readonly FigureAnchor[] = [],
  ): Figure => ({
    id,
    name,
    about,
    group: 'pattern',
    family,
    ...SIZE,
    forms: [{ is: 'rect', x: 0, y: 0, width: 100, height: 100, round: 0.08 }, ...forms],
    anchors: sided(sides, roles),
    text: { x: 0.04, y: 0.74, width: 0.92, height: 0.24 },
  });

export const creational = pattern('Creational');
export const structural = pattern('Structural');
export const behavioral = pattern('Behavioral');
export const architectural = pattern('Architectural');
