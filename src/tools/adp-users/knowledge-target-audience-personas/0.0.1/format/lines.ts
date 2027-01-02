/* The line of an opinion: one Bezier curve from the picture of the persona to the box of the topic, at whatever angle the
   two are to each other, with what it says in the middle of it. Each bends a little in its own way, and always in the
   same way, so that a diagram looks grown and not ruled. */
import type { Point } from '../../../../../core/platform/shapes';
import { widthOf } from '../../../../../core/platform/texts/text-width';
import { PERSONA_BOX, PICTURE, SAYS, TOPIC_BOX } from './places';

/** A cubic Bezier curve: where it begins and ends, the two points that pull at it, and the middle of it. */
export interface Curve {
  readonly from: Point;
  readonly pulls: readonly [Point, Point];
  readonly to: Point;
  readonly middle: Point;
}
/** How far the two points that pull at a curve are beside the straight line, as a part of its length. */
export type Bend = readonly [number, number];
/** The bend of a line that does not end at something yet. */
export const LOOSE: Bend = [0.16, 0.1];
/** The middle of the picture of a persona, and that of a topic, by the corner of its box. */
export const centerOfPersona = ({ x, y }: Point): Point => ({
  x: x + PERSONA_BOX.width / 2,
  y: y + PICTURE.top + PICTURE.size / 2,
});
export const centerOfTopic = ({ x, y }: Point): Point => ({
  x: x + TOPIC_BOX.width / 2,
  y: y + TOPIC_BOX.height / 2,
});
/** The bend of the line between two things, by their ids: to the one or the other side, and some more than others. */
export function bendOf(persona: string, topic: string): Bend {
  let sum = 2_166_136_261;
  for (const letter of `${persona} ${topic}`) {
    sum = Math.imul(sum ^ (letter.codePointAt(0) ?? 0), 16_777_619) >>> 0;
  }
  /* the last bits of such a sum are the least mixed */
  sum = Math.imul(sum ^ (sum >>> 15), 2_246_822_507) >>> 0;
  const part = (from: number): number => ((sum >>> from) & 255) / 255;
  const to = sum >>> 31 ? 1 : -1;
  return [to * (0.14 + 0.14 * part(0)), to * (0.04 + 0.2 * part(8))];
}
/** The curve between two points. */
export function curveBetween(from: Point, to: Point, [near, far]: Bend): Curve {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const beside = (along: number, bend: number): Point => ({
    x: from.x + dx * along - dy * bend,
    y: from.y + dy * along + dx * bend,
  });
  const pulls = [beside(0.33, near), beside(0.67, far)] as const;
  const middle = {
    x: (from.x + 3 * (pulls[0].x + pulls[1].x) + to.x) / 8,
    y: (from.y + 3 * (pulls[0].y + pulls[1].y) + to.y) / 8,
  };
  return { from, pulls, to, middle };
}
/** The curve between a persona and a topic, from the edge of the one to the edge of the other. */
export function lineBetween(persona: Point, topic: Point, bend: Bend): Curve {
  const [a, b] = [centerOfPersona(persona), centerOfTopic(topic)];
  const [near, far] = curveBetween(a, b, bend).pulls;
  const out = Math.min(1, PICTURE.size / 2 / (Math.hypot(near.x - a.x, near.y - a.y) || 1));
  const into = Math.min(
    1,
    TOPIC_BOX.width / 2 / (Math.abs(far.x - b.x) || 1e-6),
    TOPIC_BOX.height / 2 / (Math.abs(far.y - b.y) || 1e-6),
  );
  return curveBetween(
    { x: a.x + (near.x - a.x) * out, y: a.y + (near.y - a.y) * out },
    { x: b.x + (far.x - b.x) * into, y: b.y + (far.y - b.y) * into },
    bend,
  );
}
/** How wide what an opinion says is drawn; one that says nothing yet is a round mark. */
export const saysWidth = (name: string | undefined): number =>
  name ? widthOf(name, 6.6, 36, SAYS.width) : SAYS.height;
