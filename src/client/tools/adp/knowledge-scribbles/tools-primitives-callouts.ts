/* The callouts (spec 100, research R10): each a description, as tools-primitive.ts says what one is. */
import { type Anchor, anchorsAt, BOX_ANCHORS, type Primitive } from './tools-primitive';

const group = 'callouts';
/* where a speech bubble points to is an anchor point of its own */
const TAIL: Anchor = { id: 'tail', x: 0.2, y: 1, leaves: 'bottom' };

export const CALLOUTS: readonly Primitive[] = [
  {
    id: 'speech',
    name: 'Speech bubble',
    group,
    width: 140,
    height: 100,
    forms: [{ is: 'polygon', points: [0, 0, 100, 0, 100, 75, 45, 75, 20, 100, 25, 75, 0, 75] }],
    anchors: [...anchorsAt([0.5, 0], [1, 0.375], [0.6, 0.75], [0, 0.375]), TAIL],
    text: { x: 0.06, y: 0.06, width: 0.88, height: 0.63 },
  },
  {
    id: 'rounded-speech',
    name: 'Rounded speech bubble',
    group,
    width: 140,
    height: 100,
    forms: [
      {
        is: 'path',
        d:
          'M 12 0 L 88 0 Q 100 0 100 12 L 100 63 Q 100 75 88 75 L 45 75 L 20 100 L 25 75 L 12 75 ' +
          'Q 0 75 0 63 L 0 12 Q 0 0 12 0 Z',
      },
    ],
    anchors: [...anchorsAt([0.5, 0], [1, 0.375], [0.6, 0.75], [0, 0.375]), TAIL],
    text: { x: 0.08, y: 0.07, width: 0.84, height: 0.61 },
  },
  {
    id: 'thought',
    name: 'Thought bubble',
    group,
    width: 140,
    height: 110,
    forms: [
      { is: 'ellipse', cx: 50, cy: 38, rx: 50, ry: 38 },
      { is: 'ellipse', cx: 28, cy: 84, rx: 8, ry: 6.5 },
      { is: 'ellipse', cx: 14, cy: 95.5, rx: 5, ry: 4.5 },
    ],
    anchors: [...anchorsAt([0.5, 0], [1, 0.38], [0.5, 0.76], [0, 0.38]), { ...TAIL, x: 0.14 }],
    text: { x: 0.16, y: 0.12, width: 0.68, height: 0.52 },
  },
  {
    id: 'cloud',
    name: 'Cloud',
    group,
    width: 140,
    height: 90,
    forms: [
      {
        is: 'path',
        d:
          'M 25 100 C 8 100 0 83.3 0 68.1 C 0 52.8 8 40.3 19 38.9 C 20 16.7 32 0 48 0 C 60 0 70 8.3 75 22.2 ' +
          'C 90 22.2 100 38.9 100 61.1 C 100 83.3 90 100 76 100 Z',
      },
    ],
    anchors: anchorsAt([0.48, 0], [1, 0.61], [0.5, 1], [0, 0.68]),
    text: { x: 0.16, y: 0.34, width: 0.68, height: 0.56 },
  },
  {
    id: 'banner',
    name: 'Banner',
    group,
    width: 160,
    height: 60,
    forms: [{ is: 'polygon', points: [0, 0, 100, 0, 88, 50, 100, 100, 0, 100, 12, 50] }],
    anchors: anchorsAt([0.5, 0], [0.88, 0.5], [0.5, 1], [0.12, 0.5]),
    text: { x: 0.16, y: 0.1, width: 0.68, height: 0.8 },
  },
  {
    id: 'bracket',
    name: 'Bracket',
    group,
    width: 140,
    height: 80,
    forms: [
      { is: 'path', paint: 'none', d: 'M 10 0 L 0 0 L 0 100 L 10 100' },
      { is: 'path', paint: 'none', d: 'M 90 0 L 100 0 L 100 100 L 90 100' },
    ],
    anchors: BOX_ANCHORS,
    text: { x: 0.08, y: 0.06, width: 0.84, height: 0.88 },
  },
];
