/* Where the name of a point stands on a map: under what the point is drawn as, centered across it, a little apart from
   it (Peter, 2026-12-14), the same on every map that draws points (a map view, GeoJSON data, NATO Vector Graphics
   data). The place is in pixels from the corner of the point's button, at which the name's middle top is put. */
import type { FeatureMark } from '../geojson';

/* how far a name stands under what it names, in pixels, clear of the ring a chosen dot or symbol gets */
export const NAME_GAP = 4;
/* a dot is drawn inside a button of POINT_SIZE pixels, POINT_INSET in from its sides, with a ring of DOT_RING around
   it (view.css of analysis-map, .gm-point and .gm-dot) */
export const POINT_SIZE = 18;
const POINT_INSET = 3;
const DOT_RING = 2;

/* the middle top of a point's name, from the corner of its button: under its dot, or, where it is drawn as a mark, whose
   button is the point's place itself, under the whole picture, so that it is clear of what the mark writes beside and
   under itself (a military symbol's modifiers, the staff of a headquarters), and centered across the mark's body (the
   symbol without its modifiers) */
export function namePlace(mark?: FeatureMark): { x: number; y: number } {
  if (!mark) {
    return { x: POINT_SIZE / 2, y: POINT_SIZE - POINT_INSET + DOT_RING + NAME_GAP };
  }
  const body = mark.body ?? { x: 0, y: 0, width: mark.width, height: mark.height };
  return { x: body.x + body.width / 2 - mark.anchor.x, y: mark.height - mark.anchor.y + NAME_GAP };
}
