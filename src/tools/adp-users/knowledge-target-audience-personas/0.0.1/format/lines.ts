/* The line of an opinion: straight from the picture of the persona to the box of the topic, at whatever angle the two are
   to each other, with what it says in the middle of what shows of it. */
import type { Point } from '../../../../../core/platform/shapes';
import { widthOf } from '../../../../../core/platform/texts/text-width';
import { PERSONA_BOX, PICTURE, SAYS, TOPIC_BOX } from './places';

/** A straight line between two points. */
export interface Line {
  readonly from: Point;
  readonly to: Point;
}
/** The middle of the picture of a persona, and that of a topic, by the corner of its box. */
export const centerOfPersona = ({ x, y }: Point): Point => ({
  x: x + PERSONA_BOX.width / 2,
  y: y + PICTURE.top + PICTURE.size / 2,
});
export const centerOfTopic = ({ x, y }: Point): Point => ({
  x: x + TOPIC_BOX.width / 2,
  y: y + TOPIC_BOX.height / 2,
});
/** The line between a persona and a topic, from the edge of the one to the edge of the other. */
export function lineBetween(persona: Point, topic: Point): Line {
  const [a, b] = [centerOfPersona(persona), centerOfTopic(topic)];
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const far = Math.hypot(dx, dy) || 1;
  const out = Math.min(0.5, PICTURE.size / 2 / far);
  const into = Math.min(
    0.5,
    TOPIC_BOX.width / 2 / (Math.abs(dx) || 1e-6),
    TOPIC_BOX.height / 2 / (Math.abs(dy) || 1e-6),
  );
  return {
    from: { x: a.x + dx * out, y: a.y + dy * out },
    to: { x: b.x - dx * into, y: b.y - dy * into },
  };
}
/** How wide what an opinion says is drawn; one that says nothing yet is a round mark. */
export const saysWidth = (name: string | undefined): number =>
  name ? widthOf(name, 6.6, 36, SAYS.width) : SAYS.height;
