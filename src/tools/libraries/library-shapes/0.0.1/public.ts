/* What other tools may use of the shapes, on either side: what a primitive is, a drawing described in a box of 100 by
   100 with the anchor points a line attaches to, how one is stretched to a box, the primitives there are, and the
   routes of a line between two ends with what is drawn at them. Nothing of it reads a page or a document. */
export {
  addPrimitive,
  type Anchor,
  anchorsAt,
  BOX_ANCHORS,
  type Form,
  GROUP_NAMES,
  outlined,
  pathParts,
  placesOf,
  type Primitive,
  PRIMITIVE_GROUPS,
  primitiveOf,
  primitives,
  primitivesBy,
  removePrimitive,
  type Side,
  SIDES,
  spelled,
  stretched,
  type Stretched,
} from './primitives/primitives';
export { FLOWCHART } from './primitives/primitives-flowchart';
export {
  distanceTo,
  LINE_ENDS,
  type LineEnd,
  markOf,
  middleOf,
  type Route,
  type RouteEnd,
  routed,
  type RouteName,
  ROUTES,
  type Tip,
  type Vector,
} from './routes';
