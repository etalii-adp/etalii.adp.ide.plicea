/* Where the boxes of a target audience personas diagram are: how large each is, and where a new one finds room. Where all
   of them go when the diagram is tidied up, arrange.ts says. */
import type { DeepReadonly, Point } from '../../../../../core/platform/shapes';
import type { PersonasDocument } from '../document';

type Diagram = DeepReadonly<PersonasDocument>;
export interface Size {
  readonly width: number;
  readonly height: number;
}
/** The box of a topic, and that around the picture of a persona and its name. */
export const TOPIC_BOX: Size = { width: 190, height: 64 };
export const PERSONA_BOX: Size = { width: 128, height: 104 };
/** The picture of a persona, in the middle of the top of its box. */
export const PICTURE = { size: 56, top: 4 } as const;

/** How high what an opinion says is drawn, and how wide at most. */
export const SAYS: Size = { width: 190, height: 28 };

/* what stays free between two boxes */
const BETWEEN = 14;

const placedOf = (doc: Diagram): Array<Point & Size> => [
  ...doc.topics.map(({ x, y }) => ({ x, y, ...TOPIC_BOX })),
  ...doc.personas.map(({ x, y }) => ({ x, y, ...PERSONA_BOX })),
];
/** The place nearest to one, down or up from it, where a box lies over none of others. */
export function freeAmong(placed: ReadonlyArray<Point & Size>, at: Point, size: Size): Point {
  const free = (y: number): boolean =>
    placed.every(
      one =>
        at.x >= one.x + one.width + BETWEEN ||
        one.x >= at.x + size.width + BETWEEN ||
        y >= one.y + one.height + BETWEEN ||
        one.y >= y + size.height + BETWEEN,
    );
  for (let off = 0; ; off += BETWEEN) {
    for (const y of [at.y + off, at.y - off]) {
      if (free(y)) {
        return { x: Math.round(at.x), y: Math.round(y) };
      }
    }
  }
}
/** The place nearest to one where a box lies over nothing of a diagram. */
export const freeAt = (doc: Diagram, at: Point, size: Size): Point => freeAmong(placedOf(doc), at, size);
