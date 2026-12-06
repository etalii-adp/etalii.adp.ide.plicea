/* The basic shapes (spec 100, research R10): each a description, as tools-primitive.ts says what one is. */
import { anchorsAt, BOX_ANCHORS, type Primitive } from './tools-primitive';

const group = 'basic';
/* a text in the whole box but its edge, and in its middle half */
const WHOLE = { x: 0.06, y: 0.06, width: 0.88, height: 0.88 };
const MIDDLE = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 };

export const BASIC: readonly Primitive[] = [
  {
    id: 'rectangle',
    name: 'Rectangle',
    group,
    width: 120,
    height: 80,
    forms: [{ is: 'rect', x: 0, y: 0, width: 100, height: 100 }],
    anchors: BOX_ANCHORS,
    text: WHOLE,
  },
  {
    id: 'rounded-rectangle',
    name: 'Rounded rectangle',
    group,
    width: 120,
    height: 80,
    forms: [{ is: 'rect', x: 0, y: 0, width: 100, height: 100, round: 0.18 }],
    anchors: BOX_ANCHORS,
    text: WHOLE,
  },
  {
    id: 'ellipse',
    name: 'Ellipse',
    group,
    width: 120,
    height: 80,
    forms: [{ is: 'ellipse', cx: 50, cy: 50, rx: 50, ry: 50 }],
    anchors: BOX_ANCHORS,
    text: { x: 0.16, y: 0.16, width: 0.68, height: 0.68 },
  },
  {
    id: 'triangle',
    name: 'Triangle',
    group,
    width: 100,
    height: 90,
    forms: [{ is: 'polygon', points: [50, 0, 100, 100, 0, 100] }],
    anchors: anchorsAt([0.5, 0], [0.75, 0.5], [0.5, 1], [0.25, 0.5]),
    text: { x: 0.26, y: 0.5, width: 0.48, height: 0.44 },
  },
  {
    id: 'diamond',
    name: 'Diamond',
    group,
    width: 100,
    height: 100,
    forms: [{ is: 'polygon', points: [50, 0, 100, 50, 50, 100, 0, 50] }],
    anchors: BOX_ANCHORS,
    text: MIDDLE,
  },
  {
    id: 'pentagon',
    name: 'Pentagon',
    group,
    width: 100,
    height: 96,
    forms: [{ is: 'polygon', points: [50, 0, 100, 38.2, 80.9, 100, 19.1, 100, 0, 38.2] }],
    anchors: anchorsAt([0.5, 0], [1, 0.382], [0.5, 1], [0, 0.382]),
    text: { x: 0.2, y: 0.3, width: 0.6, height: 0.6 },
  },
  {
    id: 'hexagon',
    name: 'Hexagon',
    group,
    width: 110,
    height: 96,
    forms: [{ is: 'polygon', points: [25, 0, 75, 0, 100, 50, 75, 100, 25, 100, 0, 50] }],
    anchors: BOX_ANCHORS,
    text: { x: 0.16, y: 0.12, width: 0.68, height: 0.76 },
  },
  {
    id: 'star',
    name: 'Star',
    group,
    width: 100,
    height: 96,
    forms: [
      {
        is: 'polygon',
        points: [
          50, 0, 61.8, 38.2, 100, 38.2, 69.1, 61.8, 80.9, 100, 50, 76.4, 19.1, 100, 30.9, 61.8, 0, 38.2, 38.2, 38.2,
        ],
      },
    ],
    anchors: anchorsAt([0.5, 0], [1, 0.382], [0.5, 0.764], [0, 0.382]),
    text: { x: 0.32, y: 0.38, width: 0.36, height: 0.3 },
  },
  {
    id: 'parallelogram',
    name: 'Parallelogram',
    group,
    width: 130,
    height: 80,
    forms: [{ is: 'polygon', points: [20, 0, 100, 0, 80, 100, 0, 100] }],
    anchors: anchorsAt([0.6, 0], [0.9, 0.5], [0.4, 1], [0.1, 0.5]),
    text: { x: 0.2, y: 0.08, width: 0.6, height: 0.84 },
  },
  {
    id: 'trapezoid',
    name: 'Trapezoid',
    group,
    width: 130,
    height: 80,
    forms: [{ is: 'polygon', points: [20, 0, 80, 0, 100, 100, 0, 100] }],
    anchors: anchorsAt([0.5, 0], [0.9, 0.5], [0.5, 1], [0.1, 0.5]),
    text: { x: 0.2, y: 0.08, width: 0.6, height: 0.84 },
  },
];
