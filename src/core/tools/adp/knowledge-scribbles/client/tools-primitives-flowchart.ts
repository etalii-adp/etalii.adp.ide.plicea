/* The shapes of a flowchart (spec 100, research R10): each a description, as tools-primitive.ts says what one is. */
import { anchorsAt, BOX_ANCHORS, type Primitive } from './tools-primitive';

const group = 'flowchart';
const WHOLE = { x: 0.06, y: 0.06, width: 0.88, height: 0.88 };

export const FLOWCHART: readonly Primitive[] = [
  {
    id: 'process',
    name: 'Process',
    group,
    width: 120,
    height: 70,
    forms: [{ is: 'rect', x: 0, y: 0, width: 100, height: 100 }],
    anchors: BOX_ANCHORS,
    text: WHOLE,
  },
  {
    id: 'decision',
    name: 'Decision',
    group,
    width: 120,
    height: 90,
    forms: [{ is: 'polygon', points: [50, 0, 100, 50, 50, 100, 0, 50] }],
    anchors: BOX_ANCHORS,
    text: { x: 0.25, y: 0.25, width: 0.5, height: 0.5 },
  },
  {
    id: 'terminator',
    name: 'Terminator',
    group,
    width: 120,
    height: 50,
    forms: [{ is: 'rect', x: 0, y: 0, width: 100, height: 100, round: 0.5 }],
    anchors: BOX_ANCHORS,
    text: { x: 0.14, y: 0.08, width: 0.72, height: 0.84 },
  },
  {
    id: 'data',
    name: 'Data',
    group,
    width: 130,
    height: 70,
    forms: [{ is: 'polygon', points: [15, 0, 100, 0, 85, 100, 0, 100] }],
    anchors: anchorsAt([0.575, 0], [0.925, 0.5], [0.425, 1], [0.075, 0.5]),
    text: { x: 0.16, y: 0.08, width: 0.68, height: 0.84 },
  },
  {
    id: 'document',
    name: 'Document',
    group,
    width: 120,
    height: 80,
    forms: [{ is: 'path', d: 'M 0 0 L 100 0 L 100 85 Q 75 70 50 85 Q 25 100 0 85 Z' }],
    anchors: anchorsAt([0.5, 0], [1, 0.45], [0.5, 0.85], [0, 0.45]),
    text: { x: 0.06, y: 0.06, width: 0.88, height: 0.66 },
  },
  {
    id: 'database',
    name: 'Database',
    group,
    width: 90,
    height: 100,
    forms: [
      {
        is: 'path',
        d:
          'M 0 15 L 0 85 C 0 93.3 22.4 100 50 100 C 77.6 100 100 93.3 100 85 L 100 15 ' +
          'C 100 6.7 77.6 0 50 0 C 22.4 0 0 6.7 0 15 Z',
      },
      /* the rim of its top, at the front */
      { is: 'path', paint: 'none', d: 'M 0 15 C 0 23.3 22.4 30 50 30 C 77.6 30 100 23.3 100 15' },
    ],
    anchors: BOX_ANCHORS,
    text: { x: 0.06, y: 0.34, width: 0.88, height: 0.5 },
  },
  {
    id: 'manual-input',
    name: 'Manual input',
    group,
    width: 120,
    height: 70,
    forms: [{ is: 'polygon', points: [0, 30, 100, 0, 100, 100, 0, 100] }],
    anchors: anchorsAt([0.5, 0.15], [1, 0.5], [0.5, 1], [0, 0.65]),
    text: { x: 0.06, y: 0.32, width: 0.88, height: 0.62 },
  },
  {
    id: 'predefined-process',
    name: 'Predefined process',
    group,
    width: 130,
    height: 70,
    forms: [
      { is: 'rect', x: 0, y: 0, width: 100, height: 100 },
      { is: 'line', x1: 12, y1: 0, x2: 12, y2: 100 },
      { is: 'line', x1: 88, y1: 0, x2: 88, y2: 100 },
    ],
    anchors: BOX_ANCHORS,
    text: { x: 0.16, y: 0.06, width: 0.68, height: 0.88 },
  },
  {
    id: 'connector',
    name: 'Connector',
    group,
    width: 50,
    height: 50,
    forms: [{ is: 'ellipse', cx: 50, cy: 50, rx: 50, ry: 50 }],
    anchors: BOX_ANCHORS,
    text: { x: 0.16, y: 0.16, width: 0.68, height: 0.68 },
  },
];
