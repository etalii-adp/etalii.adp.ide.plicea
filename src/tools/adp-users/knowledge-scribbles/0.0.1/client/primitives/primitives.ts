/* The primitives the tool has (spec 100, research R10): the descriptions of the six groups, joined, by what a shape
   names them. A shape names its primitive as <group>/<id>, so an id and a group are never changed; a name is in no
   file and may be. Adding a primitive is adding its description to the list of its group, or handing it to
   addPrimitive: the Toolbox then offers it, and a shape of it is drawn, connected, written and read. What a
   description is, is said in primitive.ts. */
import { GROUP_NAMES, type Primitive, PRIMITIVE_GROUPS, type PrimitiveGroup, spelled } from './primitive';
import { ARROWS } from './primitives-arrows';
import { BASIC } from './primitives-basic';
import { CALLOUTS } from './primitives-callouts';
import { FLOWCHART } from './primitives-flowchart';
import { PEOPLE } from './primitives-people';
import { SYMBOLS } from './primitives-symbols';

export {
  type Anchor,
  anchorsAt,
  BOX_ANCHORS,
  type Form,
  GROUP_NAMES,
  type Outline,
  outlined,
  type Paint,
  type PathPart,
  pathParts,
  placesOf,
  type Primitive,
  PRIMITIVE_GROUPS,
  type PrimitiveGroup,
  type Side,
  SIDES,
  spelled,
  stretched,
  type Stretched,
} from './primitive';

/* the primitives the tool has, by what a shape names them, in the order of their groups and of each group's list */
const all = new Map<string, Primitive>();
/* Adds a primitive to those the tool has: all it takes for the Toolbox to offer it and for a shape of it to be drawn,
   connected, written and read. One that is there under the same group and id is replaced. */
export function addPrimitive(primitive: Primitive): void {
  all.set(spelled(primitive), primitive);
}
/* takes one out again, as a test does with the one it added */
export function removePrimitive(primitive: Pick<Primitive, 'group' | 'id'>): void {
  all.delete(spelled(primitive));
}
for (const primitive of [...BASIC, ...ARROWS, ...FLOWCHART, ...CALLOUTS, ...PEOPLE, ...SYMBOLS]) {
  addPrimitive(primitive);
}

export const primitives = (): readonly Primitive[] => [...all.values()];
/* the primitive a shape names, or none where the tool has no such one */
export const primitiveOf = (name: string): Primitive | undefined => all.get(name);
/* the primitives group by group, as the Toolbox shows them: a group that has none is left out */
export const primitivesBy = (): Array<{ group: PrimitiveGroup; title: string; primitives: Primitive[] }> =>
  PRIMITIVE_GROUPS.map(group => ({
    group,
    title: GROUP_NAMES[group],
    primitives: primitives().filter(primitive => primitive.group === group),
  })).filter(group => group.primitives.length);
