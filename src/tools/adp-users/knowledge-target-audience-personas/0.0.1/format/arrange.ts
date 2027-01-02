/* Tidies a target audience personas diagram up as a graph: everything near what it is joined with, and as few lines as
   can be that cross or that run over something else. It begins with the topics in a ring and the personas around them,
   and moves one thing at a time to wherever that makes the whole better, in smaller and smaller steps. The same diagram
   always gets the same places. Nothing here draws. */
import type { Point } from '../../../../../core/platform/shapes';
import { nth } from '../../../../../core/platform/present';
import type { PersonasDocument } from '../document';
import { type Bend, type Curve, bendOf, lineBetween, saysWidth } from './lines';
import { PERSONA_BOX, SAYS, type Size, TOPIC_BOX, freeAmong } from './places';

/* what stays free around a box, how long a line is best, and how often a thing is moved: fewer times where there are
   many, so that a large diagram is tidied in a moment too */
const AROUND = 22;
const LONG = 200;
const WORK = 6_000_000;
const MOST_MOVES = 24_000;
/* how much wider than high a diagram is best, as the room it is shown in is */
const WIDE = 1.3;
/* what each thing that is not good costs */
const COSTS = { over: 60, saysOver: 40, through: 30, crosses: 14, long: 0.05, apart: 9, spread: 0.03 } as const;

interface Box extends Size {
  x: number;
  y: number;
}
/* a straight piece of a line */
interface Piece {
  readonly from: Point;
  readonly to: Point;
}
interface Joined {
  readonly persona: number;
  readonly topic: number;
  readonly width: number;
  readonly bend: Bend;
}
/* an opinion as it is drawn: its curve, which bends so little that two straight pieces say where it runs */
interface Drawn {
  readonly curve: Curve;
  readonly pieces: readonly [Piece, Piece];
  /* the box its pieces are in: what is beside it is not looked at, which most things are */
  readonly room: Box;
  readonly says: Box;
}

/* numbers that look like chance and are the same every time */
function chance(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 2 ** 32;
  };
}
/* how much two boxes are over each other, from 0 to 1, with some room around them */
function over(a: Box, b: Box, around: number): number {
  const wide = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) + around;
  const high = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) + around;
  return wide > 0 && high > 0
    ? 0.3 + (0.7 * Math.min(wide, high)) / (Math.min(a.width, b.width, a.height, b.height) + around)
    : 0;
}
const side = (a: Point, b: Point, c: Point): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const crosses = (a: Piece, b: Piece): boolean =>
  side(a.from, a.to, b.from) * side(a.from, a.to, b.to) < 0 &&
  side(b.from, b.to, a.from) * side(b.from, b.to, a.to) < 0;
const beside = (a: Box, b: Box): boolean =>
  a.x > b.x + b.width || b.x > a.x + a.width || a.y > b.y + b.height || b.y > a.y + a.height;
const cross = (a: Drawn, b: Drawn): boolean =>
  !beside(a.room, b.room) && a.pieces.some(one => b.pieces.some(other => crosses(one, other)));
/* whether a line runs through a box: over one of its diagonals */
function through({ pieces, room }: Drawn, box: Box): boolean {
  if (beside(room, box)) {
    return false;
  }
  const { x, y, width, height } = box;
  const down = { from: { x, y }, to: { x: x + width, y: y + height } };
  const up = { from: { x: x + width, y }, to: { x, y: y + height } };
  return pieces.some(piece => crosses(piece, down) || crosses(piece, up));
}

/* the diagram while it is tidied: the boxes of the topics, then those of the personas */
class Plan {
  readonly boxes: Box[];
  private readonly topics: number;
  private readonly joined: readonly Joined[];
  /* the lines as the boxes stand now */
  private lines: readonly Drawn[];
  constructor(doc: PersonasDocument) {
    this.topics = doc.topics.length;
    const [topicAt, personaAt] = [doc.topics, doc.personas].map(
      list => new Map(list.map((one, at) => [one.id, at] as const)),
    );
    this.joined = doc.opinions.flatMap(one => {
      const [topic, persona] = [topicAt?.get(one.topic), personaAt?.get(one.persona)];
      return topic === undefined || persona === undefined
        ? []
        : [{ topic, persona: persona + this.topics, width: saysWidth(one.name), bend: bendOf(one.persona, one.topic) }];
    });
    this.boxes = this.rings(doc.personas.length);
    this.lines = this.joined.map(one => this.drawn(one));
  }
  /* the topics in a ring, and around it each persona on the side of what it has an opinion on */
  private rings(personas: number): Box[] {
    const ring = this.topics < 2 ? 0 : Math.max(150, (this.topics * 250) / (2 * Math.PI));
    const around = (at: number, of: number): number => (2 * Math.PI * at) / Math.max(1, of) - Math.PI;
    const at = (angle: number, far: number, size: Size): Box => ({
      x: Math.cos(angle) * far * WIDE - size.width / 2,
      y: Math.sin(angle) * far - size.height / 2,
      ...size,
    });
    const topics = Array.from({ length: this.topics }, (_, one) => at(around(one, this.topics), ring, TOPIC_BOX));
    const wanted = Array.from({ length: personas }, (_, one) => {
      const on = this.joined.filter(({ persona }) => persona === one + this.topics);
      const [x, y] = [Math.cos, Math.sin].map(part =>
        on.reduce((sum, { topic }) => sum + part(around(topic, this.topics)), 0),
      );
      return { one, angle: on.length && ring ? Math.atan2(y ?? 0, x ?? 0) : around(one, personas) };
    }).sort((a, b) => a.angle - b.angle || a.one - b.one);
    const outer = Math.max(ring + 240, (personas * 170) / (2 * Math.PI));
    const placed: Box[] = [];
    wanted.forEach(({ one }, place) => {
      placed[one] = at(around(place, personas), outer, PERSONA_BOX);
    });
    return [...topics, ...placed];
  }
  /* how much there is to look at for one move of one thing */
  get work(): number {
    const { length } = this.boxes;
    return length + ((2 * this.joined.length) / Math.max(1, length)) * (length + this.joined.length);
  }
  private drawn({ persona, topic, width, bend }: Joined): Drawn {
    const curve = lineBetween(nth(this.boxes, persona), nth(this.boxes, topic), bend);
    const { from, middle, to } = curve;
    const [x, y] = [Math.min(from.x, middle.x, to.x), Math.min(from.y, middle.y, to.y)];
    return {
      curve,
      room: {
        x,
        y,
        width: Math.max(from.x, middle.x, to.x) - x,
        height: Math.max(from.y, middle.y, to.y) - y,
      },
      pieces: [
        { from, to: middle },
        { from: middle, to },
      ],
      says: { x: middle.x - width / 2, y: middle.y - SAYS.height / 2, width, height: SAYS.height },
    };
  }
  /* draws the lines of what was moved again */
  follow(moved: ReadonlySet<number>): void {
    this.lines = this.lines.map((was, at) => {
      const one = nth(this.joined, at);
      return moved.has(one.persona) || moved.has(one.topic) ? this.drawn(one) : was;
    });
  }
  /* How far from good what some of the boxes have to do with is, the lines that end at them included: only that changes
     when they are moved. */
  cost(moved: ReadonlySet<number>): number {
    const { boxes, joined, lines } = this;
    const goes = joined.map(({ persona, topic }) => moved.has(persona) || moved.has(topic));
    let cost = 0;
    for (const at of moved) {
      const box = nth(boxes, at);
      cost += COSTS.spread * (Math.abs(box.x + box.width / 2) / WIDE + Math.abs(box.y + box.height / 2));
      boxes.forEach((other, one) => {
        cost += one !== at && !(moved.has(one) && one < at) ? COSTS.over * over(box, other, AROUND) : 0;
      });
    }
    const all = [...boxes.keys()];
    const those = [...moved].sort((a, b) => a - b);
    lines.forEach((drawn, at) => {
      const own = nth(joined, at);
      /* a line that stays where it is has to do with what is moved alone */
      for (const one of goes[at] ? all : those) {
        const box = nth(boxes, one);
        cost += COSTS.saysOver * over(drawn.says, box, 8);
        const ends = one === own.persona || one === own.topic;
        cost += !ends && through(drawn, box) ? COSTS.through : 0;
      }
      if (!goes[at]) {
        return;
      }
      lines.forEach((other, one) => {
        cost += one === at || (goes[one] && one < at) ? 0 : between(drawn, other);
      });
      const { from, to } = drawn.curve;
      cost += COSTS.long * Math.abs(Math.hypot(to.x - from.x, to.y - from.y) - LONG);
    });
    return cost;
  }
}
/* what two lines cost each other */
function between(a: Drawn, b: Drawn): number {
  return (
    COSTS.saysOver * over(a.says, b.says, 8) +
    (cross(a, b) ? COSTS.crosses : 0) +
    (through(a, b.says) ? COSTS.apart : 0) +
    (through(b, a.says) ? COSTS.apart : 0)
  );
}

/** Puts everything where the diagram is read best as a graph. */
export function arrange(doc: PersonasDocument): string {
  const plan = new Plan(doc);
  const { boxes } = plan;
  if (!boxes.length) {
    return '';
  }
  const moves = Math.min(MOST_MOVES, Math.round(WORK / plan.work));
  const next = chance(boxes.length * 104729 + doc.opinions.length);
  const any = (): number => Math.floor(next() * boxes.length);
  const placesNow = (): Point[] => boxes.map(({ x, y }) => ({ x, y }));
  let cost = 0;
  let best = { cost, places: placesNow() };
  for (let move = 0; move < moves; move++) {
    const left = 1 - move / moves;
    const at = any();
    const swapped = next() < 0.1 ? any() : at;
    const [box, other] = [nth(boxes, at), nth(boxes, swapped)];
    const [was, its] = [
      { x: box.x, y: box.y },
      { x: other.x, y: other.y },
    ];
    const moved = new Set([at, swapped]);
    const before = plan.cost(moved);
    if (swapped === at) {
      const far = 12 + 320 * left * left;
      box.x += (next() - 0.5) * 2 * far;
      box.y += (next() - 0.5) * 2 * far;
    } else {
      /* the two change places */
      Object.assign(box, its);
      Object.assign(other, was);
    }
    plan.follow(moved);
    const worse = plan.cost(moved) - before;
    /* something worse is taken now and then, and less and less, so that it does not stay at the first that will do */
    if (worse > 0 && next() >= Math.exp(-worse / (0.05 + 14 * left * left))) {
      Object.assign(other, its);
      Object.assign(box, was);
      plan.follow(moved);
      continue;
    }
    cost += worse;
    if (cost < best.cost) {
      best = { cost, places: placesNow() };
    }
  }
  const [left, top] = [Math.min(...best.places.map(one => one.x)), Math.min(...best.places.map(one => one.y))];
  /* in a large diagram, whose parts are moved a few times each, one may still be over another */
  const placed: Array<Point & Size> = [];
  [...doc.topics, ...doc.personas].forEach((one, at) => {
    const [place, { width, height }] = [nth(best.places, at), nth(boxes, at)];
    const free = freeAmong(placed, { x: place.x - left, y: place.y - top }, { width, height });
    [one.x, one.y] = [free.x, free.y];
    placed.push({ ...free, width, height });
  });
  return '';
}
