/* Where the boxes of a target audience personas diagram are: how large each is, where a new one finds room, and where
   all of them go where a person lets the diagram be tidied up: the topics in the middle, one under the other, and the
   personas at both sides, each as near as can be to what it has an opinion on. */
import type { DeepReadonly, Point } from '../../../../../core/platform/shapes';
import type { Persona, PersonasDocument } from '../document';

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

/* what stays free between two boxes, and between the columns and the rows of a tidy diagram */
const BETWEEN = 14;
const ASIDE = 180;
const TOPIC_ROW = 120;
const PERSONA_ROW = PERSONA_BOX.height + 28;

const placedOf = (doc: Diagram): Array<Point & Size> => [
  ...doc.topics.map(({ x, y }) => ({ x, y, ...TOPIC_BOX })),
  ...doc.personas.map(({ x, y }) => ({ x, y, ...PERSONA_BOX })),
];
/** The place nearest to one, down or up from it, where a box lies over no other. */
export function freeAt(doc: Diagram, at: Point, size: Size): Point {
  const placed = placedOf(doc);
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

/** Puts the topics in the middle and the personas at both sides of them. */
export function arrange(doc: PersonasDocument): string {
  const rowOf = new Map(doc.topics.map((topic, row) => [topic.id, row] as const));
  const middle = (doc.topics.length - 1) / 2;
  /* how far down the topics are that a persona has an opinion on; in the middle where it has none */
  const downOf = new Map(
    doc.personas.map(persona => {
      const rows = doc.opinions.flatMap(one => (one.persona === persona.id ? (rowOf.get(one.topic) ?? []) : []));
      return [persona.id, rows.length ? rows.reduce((sum, row) => sum + row, 0) / rows.length : middle] as const;
    }),
  );
  const ordered = [...doc.personas].sort((a, b) => (downOf.get(a.id) ?? 0) - (downOf.get(b.id) ?? 0));
  const sides: readonly Persona[][] = [0, 1].map(side => ordered.filter((_, at) => at % 2 === side));
  const tall = (rows: number, row: number, height: number): number => (rows ? (rows - 1) * row + height : 0);
  const height = Math.max(
    tall(doc.topics.length, TOPIC_ROW, TOPIC_BOX.height),
    ...sides.map(side => tall(side.length, PERSONA_ROW, PERSONA_BOX.height)),
  );
  const topicLeft = PERSONA_BOX.width + ASIDE;
  const topicTop = (height - tall(doc.topics.length, TOPIC_ROW, TOPIC_BOX.height)) / 2;
  doc.topics.forEach((topic, row) => {
    [topic.x, topic.y] = [topicLeft, Math.round(topicTop + row * TOPIC_ROW)];
  });
  sides.forEach((side, at) => {
    const top = (height - tall(side.length, PERSONA_ROW, PERSONA_BOX.height)) / 2;
    side.forEach((persona, row) => {
      persona.x = at ? topicLeft + TOPIC_BOX.width + ASIDE : 0;
      persona.y = Math.round(top + row * PERSONA_ROW);
    });
  });
  return '';
}
