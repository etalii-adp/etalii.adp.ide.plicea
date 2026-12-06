/* People and devices (spec 100, research R10): each a description, as tools-primitive.ts says what one is. A form is
   stretched with the box, so what is round at the size a shape is dropped at has radii that differ by as much as the
   sides of that size do. */
import { anchorsAt, BOX_ANCHORS, type Primitive } from './tools-primitive';

const group = 'people';

export const PEOPLE: readonly Primitive[] = [
  {
    id: 'person',
    name: 'Person',
    group,
    width: 60,
    height: 100,
    forms: [
      { is: 'path', d: 'M 0 100 L 0 62 Q 0 40 28 40 L 72 40 Q 100 40 100 62 L 100 100 Z' },
      { is: 'ellipse', cx: 50, cy: 17, rx: 28, ry: 17 },
    ],
    anchors: anchorsAt([0.5, 0], [1, 0.7], [0.5, 1], [0, 0.7]),
    text: { x: 0.08, y: 0.48, width: 0.84, height: 0.46 },
  },
  {
    id: 'group',
    name: 'Group',
    group,
    width: 110,
    height: 90,
    forms: [
      /* the one at the back, then the one in front */
      { is: 'path', d: 'M 45 78 L 45 60 Q 45 40 62 40 L 82 40 Q 100 40 100 60 L 100 78 Z' },
      { is: 'ellipse', cx: 72, cy: 17, rx: 14, ry: 17 },
      { is: 'path', d: 'M 0 100 L 0 80 Q 0 56 20 56 L 52 56 Q 72 56 72 80 L 72 100 Z' },
      { is: 'ellipse', cx: 36, cy: 33, rx: 16, ry: 19.5 },
    ],
    anchors: anchorsAt([0.72, 0], [1, 0.62], [0.36, 1], [0, 0.82]),
    text: { x: 0.04, y: 0.6, width: 0.62, height: 0.36 },
  },
  {
    id: 'laptop',
    name: 'Laptop',
    group,
    width: 120,
    height: 80,
    forms: [
      { is: 'rect', x: 12, y: 0, width: 76, height: 74, round: 0.08 },
      { is: 'polygon', points: [12, 74, 88, 74, 100, 100, 0, 100] },
    ],
    anchors: anchorsAt([0.5, 0], [0.88, 0.37], [0.5, 1], [0.12, 0.37]),
    text: { x: 0.17, y: 0.06, width: 0.66, height: 0.6 },
  },
  {
    id: 'phone',
    name: 'Phone',
    group,
    width: 60,
    height: 110,
    forms: [
      { is: 'rect', x: 0, y: 0, width: 100, height: 100, round: 0.16 },
      { is: 'line', x1: 0, y1: 12, x2: 100, y2: 12 },
      { is: 'line', x1: 0, y1: 84, x2: 100, y2: 84 },
      { is: 'ellipse', paint: 'line', cx: 50, cy: 92, rx: 6.4, ry: 3.5 },
    ],
    anchors: BOX_ANCHORS,
    text: { x: 0.1, y: 0.16, width: 0.8, height: 0.64 },
  },
  {
    id: 'server',
    name: 'Server',
    group,
    width: 90,
    height: 110,
    forms: [
      { is: 'rect', x: 0, y: 0, width: 100, height: 100, round: 0.06 },
      { is: 'line', x1: 0, y1: 33.3, x2: 100, y2: 33.3 },
      { is: 'line', x1: 0, y1: 66.7, x2: 100, y2: 66.7 },
      { is: 'ellipse', paint: 'line', cx: 14, cy: 16.7, rx: 4.4, ry: 3.6 },
      { is: 'ellipse', paint: 'line', cx: 14, cy: 50, rx: 4.4, ry: 3.6 },
      { is: 'ellipse', paint: 'line', cx: 14, cy: 83.3, rx: 4.4, ry: 3.6 },
    ],
    anchors: BOX_ANCHORS,
    text: { x: 0.26, y: 0.36, width: 0.7, height: 0.28 },
  },
  {
    id: 'meter',
    name: 'Meter',
    group,
    width: 100,
    height: 100,
    forms: [
      { is: 'ellipse', cx: 50, cy: 50, rx: 50, ry: 50 },
      /* its scale, its hand and where the hand turns */
      { is: 'path', paint: 'none', d: 'M 15 62 A 37 37 0 1 1 85 62' },
      { is: 'line', x1: 50, y1: 50, x2: 74, y2: 28 },
      { is: 'ellipse', paint: 'line', cx: 50, cy: 50, rx: 5, ry: 5 },
    ],
    anchors: BOX_ANCHORS,
    text: { x: 0.25, y: 0.66, width: 0.5, height: 0.22 },
  },
];
