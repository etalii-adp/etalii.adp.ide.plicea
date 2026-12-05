/* The symbols (spec 100, research R10): each a description, as tools-primitive.ts says what one is. */
import { anchorsAt, BOX_ANCHORS, type Primitive } from './tools-primitive';

const group = 'symbols';
const MIDDLE = { x: 0.35, y: 0.35, width: 0.3, height: 0.3 };

export const SYMBOLS: readonly Primitive[] = [
  {
    id: 'check',
    name: 'Check mark',
    group,
    width: 80,
    height: 80,
    forms: [{ is: 'polygon', points: [0, 55, 15, 38, 38, 62, 85, 0, 100, 17, 38, 100] }],
    anchors: anchorsAt([0.85, 0], [1, 0.17], [0.38, 1], [0, 0.55]),
    text: { x: 0.26, y: 0.56, width: 0.26, height: 0.3 },
  },
  {
    id: 'cross',
    name: 'Cross',
    group,
    width: 80,
    height: 80,
    forms: [
      {
        is: 'polygon',
        points: [0, 15, 15, 0, 50, 35, 85, 0, 100, 15, 65, 50, 100, 85, 85, 100, 50, 65, 15, 100, 0, 85, 35, 50],
      },
    ],
    anchors: anchorsAt([0.5, 0.35], [0.65, 0.5], [0.5, 0.65], [0.35, 0.5]),
    text: MIDDLE,
  },
  {
    id: 'plus',
    name: 'Plus',
    group,
    width: 80,
    height: 80,
    forms: [
      {
        is: 'polygon',
        points: [35, 0, 65, 0, 65, 35, 100, 35, 100, 65, 65, 65, 65, 100, 35, 100, 35, 65, 0, 65, 0, 35, 35, 35],
      },
    ],
    anchors: BOX_ANCHORS,
    text: MIDDLE,
  },
  {
    id: 'warning',
    name: 'Warning',
    group,
    width: 90,
    height: 80,
    forms: [
      { is: 'polygon', points: [50, 0, 100, 100, 0, 100] },
      { is: 'line', x1: 50, y1: 36, x2: 50, y2: 68 },
      { is: 'ellipse', paint: 'line', cx: 50, cy: 82, rx: 4, ry: 4.5 },
    ],
    anchors: anchorsAt([0.5, 0], [0.75, 0.5], [0.5, 1], [0.25, 0.5]),
    text: { x: 0.56, y: 0.6, width: 0.3, height: 0.34 },
  },
  {
    id: 'light-bulb',
    name: 'Light bulb',
    group,
    width: 70,
    height: 100,
    forms: [
      {
        is: 'path',
        d:
          'M 50 0 C 78 0 100 16 100 36 C 100 50 90 58 80 66 C 76 70 74 74 74 80 L 26 80 C 26 74 24 70 20 66 ' +
          'C 10 58 0 50 0 36 C 0 16 22 0 50 0 Z',
      },
      { is: 'line', x1: 30, y1: 90, x2: 70, y2: 90 },
      { is: 'line', x1: 37, y1: 100, x2: 63, y2: 100 },
    ],
    anchors: anchorsAt([0.5, 0], [1, 0.36], [0.5, 1], [0, 0.36]),
    text: { x: 0.2, y: 0.14, width: 0.6, height: 0.5 },
  },
  {
    id: 'heart',
    name: 'Heart',
    group,
    width: 90,
    height: 80,
    forms: [
      {
        is: 'path',
        d:
          'M 50 100 C 20 75 0 55 0 30 C 0 12 13 0 28 0 C 38 0 46 6 50 16 C 54 6 62 0 72 0 C 87 0 100 12 100 30 ' +
          'C 100 55 80 75 50 100 Z',
      },
    ],
    anchors: anchorsAt([0.5, 0.16], [1, 0.3], [0.5, 1], [0, 0.3]),
    text: { x: 0.24, y: 0.2, width: 0.52, height: 0.4 },
  },
  {
    id: 'lightning',
    name: 'Lightning',
    group,
    width: 60,
    height: 100,
    forms: [{ is: 'polygon', points: [62, 0, 0, 56, 40, 56, 22, 100, 100, 42, 58, 42, 88, 0] }],
    anchors: anchorsAt([0.75, 0], [1, 0.42], [0.22, 1], [0, 0.56]),
    text: { x: 0.34, y: 0.42, width: 0.3, height: 0.14 },
  },
  {
    id: 'gear',
    name: 'Gear',
    group,
    width: 90,
    height: 90,
    forms: [
      {
        is: 'polygon',
        points: [
          87, 41.1, 99.4, 42.2, 99.4, 57.8, 87, 58.9, 82.4, 69.9, 90.5, 79.4, 79.4, 90.5, 69.9, 82.4, 58.9, 87, 57.8,
          99.4, 42.2, 99.4, 41.1, 87, 30.1, 82.4, 20.6, 90.5, 9.5, 79.4, 17.6, 69.9, 13, 58.9, 0.6, 57.8, 0.6, 42.2, 13,
          41.1, 17.6, 30.1, 9.5, 20.6, 20.6, 9.5, 30.1, 17.6, 41.1, 13, 42.2, 0.6, 57.8, 0.6, 58.9, 13, 69.9, 17.6,
          79.4, 9.5, 90.5, 20.6, 82.4, 30.1,
        ],
      },
      /* the hole of its axle */
      { is: 'ellipse', paint: 'none', cx: 50, cy: 50, rx: 16, ry: 16 },
    ],
    anchors: BOX_ANCHORS,
    text: { x: 0.36, y: 0.36, width: 0.28, height: 0.28 },
  },
  {
    id: 'lock',
    name: 'Lock',
    group,
    width: 70,
    height: 100,
    forms: [
      /* its shackle, its body and its keyhole */
      { is: 'path', paint: 'none', d: 'M 22 45 L 22 28 C 22 12.5 34.5 0 50 0 C 65.5 0 78 12.5 78 28 L 78 45' },
      { is: 'rect', x: 0, y: 45, width: 100, height: 55, round: 0.12 },
      { is: 'ellipse', paint: 'line', cx: 50, cy: 70, rx: 8.5, ry: 6 },
    ],
    anchors: anchorsAt([0.5, 0], [1, 0.72], [0.5, 1], [0, 0.72]),
    text: { x: 0.1, y: 0.8, width: 0.8, height: 0.16 },
  },
];
