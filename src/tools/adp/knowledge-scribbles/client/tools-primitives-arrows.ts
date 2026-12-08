/* The arrows (spec 100, research R10): each a description, as tools-primitive.ts says what one is. An arrow is a shape
   with a fill, and not a connection line: it attaches to nothing. */
import { type Anchor, anchorsAt, type Primitive } from './tools-primitive';

const group = 'arrows';
/* the point of an arrow is an anchor point of its own, beside the four of the sides, where it is none of them */
const point = (x: number, y: number, leaves: Anchor['leaves']): Anchor => ({ id: 'point', x, y, leaves });

export const ARROWS: readonly Primitive[] = [
  {
    id: 'right',
    name: 'Arrow right',
    group,
    width: 120,
    height: 60,
    forms: [{ is: 'polygon', points: [0, 30, 60, 30, 60, 0, 100, 50, 60, 100, 60, 70, 0, 70] }],
    anchors: anchorsAt([0.3, 0.3], [1, 0.5], [0.3, 0.7], [0, 0.5]),
    text: { x: 0.04, y: 0.32, width: 0.7, height: 0.36 },
  },
  {
    id: 'left',
    name: 'Arrow left',
    group,
    width: 120,
    height: 60,
    forms: [{ is: 'polygon', points: [100, 30, 40, 30, 40, 0, 0, 50, 40, 100, 40, 70, 100, 70] }],
    anchors: anchorsAt([0.7, 0.3], [1, 0.5], [0.7, 0.7], [0, 0.5]),
    text: { x: 0.26, y: 0.32, width: 0.7, height: 0.36 },
  },
  {
    id: 'up',
    name: 'Arrow up',
    group,
    width: 60,
    height: 120,
    forms: [{ is: 'polygon', points: [30, 100, 30, 40, 0, 40, 50, 0, 100, 40, 70, 40, 70, 100] }],
    anchors: anchorsAt([0.5, 0], [0.7, 0.7], [0.5, 1], [0.3, 0.7]),
    text: { x: 0.32, y: 0.42, width: 0.36, height: 0.54 },
  },
  {
    id: 'down',
    name: 'Arrow down',
    group,
    width: 60,
    height: 120,
    forms: [{ is: 'polygon', points: [30, 0, 70, 0, 70, 60, 100, 60, 50, 100, 0, 60, 30, 60] }],
    anchors: anchorsAt([0.5, 0], [0.7, 0.3], [0.5, 1], [0.3, 0.3]),
    text: { x: 0.32, y: 0.04, width: 0.36, height: 0.54 },
  },
  {
    id: 'both',
    name: 'Arrow both ways',
    group,
    width: 140,
    height: 60,
    forms: [
      { is: 'polygon', points: [0, 50, 25, 0, 25, 30, 75, 30, 75, 0, 100, 50, 75, 100, 75, 70, 25, 70, 25, 100] },
    ],
    anchors: anchorsAt([0.5, 0.3], [1, 0.5], [0.5, 0.7], [0, 0.5]),
    text: { x: 0.2, y: 0.32, width: 0.6, height: 0.36 },
  },
  {
    id: 'chevron',
    name: 'Chevron',
    group,
    width: 110,
    height: 70,
    forms: [{ is: 'polygon', points: [0, 0, 70, 0, 100, 50, 70, 100, 0, 100, 30, 50] }],
    anchors: anchorsAt([0.35, 0], [1, 0.5], [0.35, 1], [0.3, 0.5]),
    text: { x: 0.32, y: 0.12, width: 0.46, height: 0.76 },
  },
  {
    id: 'bent',
    name: 'Bent arrow',
    group,
    width: 100,
    height: 100,
    forms: [{ is: 'polygon', points: [0, 100, 0, 20, 65, 20, 65, 0, 100, 35, 65, 70, 65, 50, 30, 50, 30, 100] }],
    anchors: [...anchorsAt([0.33, 0.2], [1, 0.35], [0.15, 1], [0, 0.6])],
    text: { x: 0.04, y: 0.23, width: 0.6, height: 0.24 },
  },
  {
    id: 'back',
    name: 'U-turn arrow',
    group,
    width: 85,
    height: 100,
    forms: [
      {
        is: 'path',
        d:
          'M 70.6 100 L 70.6 37.5 C 70.6 30.6 64 25 55.9 25 C 47.8 25 41.2 30.6 41.2 37.5 L 41.2 65 L 52.9 65 ' +
          'L 26.5 100 L 0 65 L 11.8 65 L 11.8 37.5 C 11.8 16.8 31.5 0 55.9 0 C 80.2 0 100 16.8 100 37.5 L 100 100 Z',
      },
    ],
    anchors: [...anchorsAt([0.559, 0], [1, 0.6], [0.853, 1], [0.118, 0.45]), point(0.265, 1, 'bottom')],
    text: { x: 0.2, y: 0.04, width: 0.72, height: 0.2 },
  },
];
