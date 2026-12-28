/* The shapes that are made of measures: a door, a window, a roof with a gable, a stair, a beam and a column. */
import { sideways } from './frames';
import { IDENTITY, type Placement, type Vec2 } from './vectors';
import type { Profile, Solid } from '../write';

/** The corners of a roof of two slopes seen from its side: eaves at the left and right, the ridge in the middle. */
export const gableProfile = (span: number, rise: number, thick: number): Vec2[] => [
  [-span / 2, 0],
  [0, rise],
  [span / 2, 0],
  [span / 2, thick],
  [0, rise + thick],
  [-span / 2, thick],
];
/** The corners of a flight of steps seen from its side. */
export function stairProfile(steps: number, riser: number, tread: number): Vec2[] {
  const points: Vec2[] = [[0, 0]];
  for (let at = 0; at < steps; at++) {
    points.push([at * tread, (at + 1) * riser], [(at + 1) * tread, (at + 1) * riser]);
  }
  points.push([steps * tread, 0]);
  return points;
}
export const GLASS = { colour: [0.62, 0.78, 0.86], clear: 0.55 } as const;
export const FRAME = { colour: [0.94, 0.94, 0.92], clear: 0 } as const;
export const LEAF = { colour: [0.52, 0.36, 0.23], clear: 0 } as const;
export const corners = (x: number, z: number, x2: number, z2: number): Vec2[] => [
  [x, z],
  [x2, z],
  [x2, z2],
  [x, z2],
];
/** The two solids of a door or a window, a frame and what is in it, in a wall whose middle is at a distance from its
    line; the x axis runs along the wall. */
export function fillingSolids(door: boolean, width: number, height: number, middle: number, thick: number): Solid[] {
  const bar = Math.min(0.06, width / 6, height / 6);
  const deep = Math.min(thick, 0.1);
  const side = (depth: number): Placement => sideways([0, middle + depth / 2, 0], [1, 0, 0], [0, 0, 1]);
  const thin = Math.min(door ? 0.045 : 0.024, deep);
  return [
    {
      profile: door
        ? {
            is: 'corners',
            outer: [
              [0, 0],
              [bar, 0],
              [bar, height - bar],
              [width - bar, height - bar],
              [width - bar, 0],
              [width, 0],
              [width, height],
              [0, height],
            ],
          }
        : { is: 'corners', outer: corners(0, 0, width, height), holes: [corners(bar, bar, width - bar, height - bar)] },
      at: side(deep),
      depth: deep,
      look: FRAME,
    },
    {
      profile: { is: 'corners', outer: corners(bar, door ? 0 : bar, width - bar, height - bar) },
      at: side(thin),
      depth: thin,
      look: door ? LEAF : GLASS,
    },
  ];
}
export const gableSolid = (length: number, span: number, rise: number, thick: number): Solid => ({
  profile: { is: 'corners', outer: gableProfile(span, rise, thick) },
  at: sideways([-length / 2, 0, 0], [0, 1, 0], [0, 0, 1]),
  depth: length,
});
export const stairSolid = (width: number, steps: number, riser: number, tread: number): Solid => ({
  profile: { is: 'corners', outer: stairProfile(steps, riser, tread) },
  at: sideways([0, width / 2, 0], [1, 0, 0], [0, 0, 1]),
  depth: width,
});
export const beamSolid = (length: number, width: number, depth: number): Solid => ({
  profile: { is: 'box', width, height: depth },
  at: sideways([0, 0, 0], [0, 1, 0], [0, 0, 1]),
  depth: length,
});
export const uprightSolid = (profile: Profile, height: number): Solid => ({ profile, at: IDENTITY, depth: height });
