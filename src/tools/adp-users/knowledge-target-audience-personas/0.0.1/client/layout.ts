/* Where everything of a target audience personas diagram is drawn: the boxes of its topics and personas, and the line of
   every opinion, with what it says in the middle. The plane is moved by as far as the boxes reach left and up, so that
   one at a negative place shows too. Nothing here draws. */
import type { DeepReadonly, PlaneBox, Point } from '../../../../../core/client/portal/tool/kit';
import type { PersonasDocument } from '../document';
import { type Bend, type Curve, LOOSE, bendOf, curveBetween, lineBetween, saysWidth } from '../format/lines';
import { PERSONA_BOX, PICTURE, SAYS, TOPIC_BOX } from '../format/places';

/* the margin around the diagram, and the room it has at least, so that a first opinion can be drawn in it */
const MARGIN = 56;
const ROOM = { width: 480, height: 320 } as const;

/** The line of an opinion, from the persona to the topic, and the box of what it says. */
export interface OpinionLine {
  readonly line: string;
  readonly says: PlaneBox;
}
export interface Laid {
  readonly topics: readonly PlaneBox[];
  readonly personas: readonly PlaneBox[];
  readonly opinions: ReadonlyArray<OpinionLine | null>;
  readonly moved: Point;
  readonly width: number;
  readonly height: number;
  /* where the document has a point of the plane */
  readonly inDocument: (on: Point) => Point;
}

const at = ({ x, y }: Point): string => `${x.toFixed(1)} ${y.toFixed(1)}`;
export const middleOf = (box: PlaneBox): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
/** The picture of a persona in its box. */
export const pictureOf = (box: PlaneBox): PlaneBox => ({
  x: box.x + (box.width - PICTURE.size) / 2,
  y: box.y + PICTURE.top,
  width: PICTURE.size,
  height: PICTURE.size,
});
const pathOf = ({ from, pulls, to }: Curve): string => `M${at(from)}C${at(pulls[0])} ${at(pulls[1])} ${at(to)}`;
/** The curve of a line while it is drawn. */
export const across = (from: Point, to: Point): string => pathOf(curveBetween(from, to, LOOSE));

/* the line of an opinion between the two, and what it says in its middle */
function opinionLine(persona: PlaneBox, topic: PlaneBox, bend: Bend, name: string | undefined): OpinionLine {
  const curve = lineBetween(persona, topic, bend);
  const width = saysWidth(name);
  return {
    line: pathOf(curve),
    says: {
      x: curve.middle.x - width / 2,
      y: curve.middle.y - SAYS.height / 2,
      width,
      height: SAYS.height,
    },
  };
}

/* the lines between boxes, those of the topics first */
function opinionLines(doc: DeepReadonly<PersonasDocument>, boxes: readonly PlaneBox[]): Array<OpinionLine | null> {
  const boxOf = new Map([...doc.topics, ...doc.personas].map((one, place) => [one.id, boxes[place]] as const));
  return doc.opinions.map(one => {
    const [persona, topic] = [boxOf.get(one.persona), boxOf.get(one.topic)];
    return persona && topic ? opinionLine(persona, topic, bendOf(one.persona, one.topic), one.name) : null;
  });
}

/** Where everything of a diagram is drawn. */
export function laidOut(doc: DeepReadonly<PersonasDocument>): Laid {
  const sized = [
    ...doc.topics.map(one => ({ x: one.x, y: one.y, ...TOPIC_BOX })),
    ...doc.personas.map(one => ({ x: one.x, y: one.y, ...PERSONA_BOX })),
  ];
  /* a line that bends outward may say what it says farther out than any box is */
  const all = [...sized, ...opinionLines(doc, sized).flatMap(one => (one ? [one.says] : []))];
  const [left, top] = [Math.min(0, ...all.map(box => box.x)), Math.min(0, ...all.map(box => box.y))];
  const moved = { x: MARGIN - left, y: MARGIN - top };
  const boxes = sized.map(box => ({ ...box, x: box.x + moved.x, y: box.y + moved.y }));
  return {
    topics: boxes.slice(0, doc.topics.length),
    personas: boxes.slice(doc.topics.length),
    opinions: opinionLines(doc, boxes),
    moved,
    inDocument: on => ({ x: on.x - moved.x, y: on.y - moved.y }),
    width: Math.max(ROOM.width, ...all.map(box => box.x + box.width + moved.x)) + MARGIN,
    height: Math.max(ROOM.height, ...all.map(box => box.y + box.height + moved.y)) + MARGIN,
  };
}
