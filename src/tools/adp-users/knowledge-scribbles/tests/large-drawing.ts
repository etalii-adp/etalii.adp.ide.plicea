/* A large drawing for the measurements of spec 100 (SC-005; research R6): five thousand strokes with two hundred
   thousand points between them, the same in every run. */
import type { ScribblesStroke } from '../../../../core/storage/documents';

export const OBJECTS = 5000;
export const POINTS = 40;
export const IDENTITY = {
  header: [],
  id: '5v0e2a6k1m9q3s7u4w8y0b2d4',
  name: 'Large',
  kind: 'adp/knowledge-scribbles@0.0.1',
};
const tenth = (value: number): number => Math.round(value * 10) / 10;
/* the strokes of the drawing, in their order */
export function largeDrawing(): ScribblesStroke[] {
  /* a number that is the same in every run, so that the document is */
  let seed = 1;
  const next = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const stroke = (at: number): ScribblesStroke => {
    const [width, height] = [tenth(40 + next() * 400), tenth(20 + next() * 200)];
    const points = Array.from({ length: POINTS }, (_, index) => [
      index === POINTS - 1 ? width : tenth(next() * width),
      index === POINTS - 1 ? height : tenth(next() * height),
    ]).flat();
    return {
      id: 's' + String(at).padStart(9, '0'),
      type: 'stroke',
      order: at,
      x: tenth(next() * 20000),
      y: tenth(next() * 20000),
      width,
      height,
      ...(at % 5 ? {} : { pen: 'marker' as const, colour: 'yellow' }),
      points,
    };
  };
  return Array.from({ length: OBJECTS }, (_, at) => stroke(at + 1));
}
