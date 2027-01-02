/* Where everything of a target audience personas diagram is drawn: the boxes of its topics and personas, and the line of
   every opinion, with what it says in the middle. The plane is moved by as far as the boxes reach left and up, so that
   one at a negative place shows too. Nothing here draws. */
import { type DeepReadonly, type PlaneBox, type Point, widthOf } from '../../../../../core/client/portal/tool/kit';
import type { PersonaOpinion, PersonasDocument } from '../document';
import { PERSONA_BOX, PICTURE, TOPIC_BOX } from '../format/places';

/* the margin around the diagram, and the room it has at least, so that a first opinion can be drawn in it */
const MARGIN = 56;
const ROOM = { width: 480, height: 320 } as const;
/* how high what an opinion says is drawn, and how wide at most */
const SAYS = { height: 28, width: 190 } as const;
/* how far apart two lines are that end at one side of a topic, at most, and what stays free at its corners */
const APART = 16;
const CORNER = 14;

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
/** A straight line, as one is while it is drawn. */
export const across = (from: Point, to: Point): string => `M${at(from)}L${at(to)}`;

/* the side of a topic a line from a persona comes in at: beside it where they do not overlap from left to right */
function sideOf(persona: PlaneBox, topic: PlaneBox): Point {
  const [a, b] = [middleOf(pictureOf(persona)), middleOf(topic)];
  return Math.abs(b.x - a.x) >= (PICTURE.size + topic.width) / 2
    ? { x: Math.sign(a.x - b.x), y: 0 }
    : { x: 0, y: Math.sign(a.y - b.y) || -1 };
}
/* the line between the two, ending off the middle of the side of the topic where others end there as well */
function lineOf(persona: PlaneBox, topic: PlaneBox, side: Point, off: number, name: string | undefined): OpinionLine {
  const [picture, middle] = [pictureOf(persona), middleOf(topic)];
  const from = middleOf(picture);
  const start = {
    x: from.x - side.x * (picture.width / 2),
    /* out of the bottom of a persona the line begins under its name */
    y: side.y < 0 ? persona.y + persona.height : from.y - side.y * (picture.height / 2),
  };
  const end = {
    x: middle.x + side.x * (topic.width / 2) + (side.y ? off : 0),
    y: middle.y + side.y * (topic.height / 2) + (side.x ? off : 0),
  };
  const bend = Math.max(24, (side.x ? Math.abs(end.x - start.x) : Math.abs(end.y - start.y)) / 2);
  const out = { x: start.x - side.x * bend, y: start.y - side.y * bend };
  const into = { x: end.x + side.x * bend, y: end.y + side.y * bend };
  const width = name ? widthOf(name, 6.6, 36, SAYS.width) : SAYS.height;
  return {
    line: `M${at(start)}C${at(out)} ${at(into)} ${at(end)}`,
    says: {
      x: (start.x + 3 * out.x + 3 * into.x + end.x) / 8 - width / 2,
      y: (start.y + 3 * out.y + 3 * into.y + end.y) / 8 - SAYS.height / 2,
      width,
      height: SAYS.height,
    },
  };
}

interface Ends {
  readonly persona: PlaneBox;
  readonly topic: PlaneBox;
  readonly side: Point;
}
/* how far off the middle each line ends, where several end at the same side of one topic: in the order of where they
   come from, so that they do not cross there */
function offsetsOf(ends: ReadonlyArray<Ends | null>): number[] {
  return ends.map(one => {
    if (!one) {
      return 0;
    }
    const along = (other: Ends): number => (one.side.x ? other.persona.y : other.persona.x);
    const same = ends
      .filter(other => other?.topic === one.topic && other.side.x === one.side.x && other.side.y === one.side.y)
      .filter(other => other !== null)
      .sort((a, b) => along(a) - along(b));
    const room = (one.side.x ? one.topic.height : one.topic.width) - 2 * CORNER;
    const gap = Math.min(APART, room / Math.max(1, same.length - 1));
    return (same.indexOf(one) - (same.length - 1) / 2) * gap;
  });
}

/** Where everything of a diagram is drawn. */
export function laidOut(doc: DeepReadonly<PersonasDocument>): Laid {
  const sized = [
    ...doc.topics.map(one => ({ x: one.x, y: one.y, ...TOPIC_BOX })),
    ...doc.personas.map(one => ({ x: one.x, y: one.y, ...PERSONA_BOX })),
  ];
  const [left, top] = [Math.min(0, ...sized.map(box => box.x)), Math.min(0, ...sized.map(box => box.y))];
  const moved = { x: MARGIN - left, y: MARGIN - top };
  const boxes = sized.map(box => ({ ...box, x: box.x + moved.x, y: box.y + moved.y }));
  const [topics, personas] = [boxes.slice(0, doc.topics.length), boxes.slice(doc.topics.length)];
  const byId = (list: ReadonlyArray<{ readonly id: string }>, drawn: readonly PlaneBox[]) =>
    new Map(list.map((one, place) => [one.id, drawn[place]] as const));
  const [topicOf, personaOf] = [byId(doc.topics, topics), byId(doc.personas, personas)];
  const ends = doc.opinions.map((one: DeepReadonly<PersonaOpinion>): Ends | null => {
    const [persona, topic] = [personaOf.get(one.persona), topicOf.get(one.topic)];
    return persona && topic ? { persona, topic, side: sideOf(persona, topic) } : null;
  });
  const offsets = offsetsOf(ends);
  return {
    topics,
    personas,
    opinions: ends.map(
      (one, place) => one && lineOf(one.persona, one.topic, one.side, offsets[place] ?? 0, doc.opinions[place]?.name),
    ),
    moved,
    inDocument: on => ({ x: on.x - moved.x, y: on.y - moved.y }),
    width: Math.max(ROOM.width, ...boxes.map(box => box.x + box.width)) + MARGIN,
    height: Math.max(ROOM.height, ...boxes.map(box => box.y + box.height)) + MARGIN,
  };
}
