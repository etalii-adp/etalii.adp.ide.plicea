/* What an element can be made as, the measures each kind has, and which entity of a file is of which kind. */
import type { Element } from '../elements';
import { namesIn } from '../../../../../../core/platform/fields';

/** What an element can be made as, with the entity it becomes and how it is drawn. */
export const KINDS = {
  wall: { type: 'IfcWall', label: 'Wall', typed: 'IfcWallType' },
  door: { type: 'IfcDoor', label: 'Door', typed: 'IfcDoorType' },
  window: { type: 'IfcWindow', label: 'Window', typed: 'IfcWindowType' },
  slab: { type: 'IfcSlab', label: 'Slab', typed: 'IfcSlabType' },
  roof: { type: 'IfcRoof', label: 'Roof', typed: 'IfcRoofType' },
  column: { type: 'IfcColumn', label: 'Column', typed: 'IfcColumnType' },
  beam: { type: 'IfcBeam', label: 'Beam', typed: 'IfcBeamType' },
  stair: { type: 'IfcStair', label: 'Stair', typed: 'IfcStairType' },
  space: { type: 'IfcSpace', label: 'Room', typed: 'IfcSpaceType' },
  furniture: { type: 'IfcFurniture', label: 'Furniture', typed: 'IfcFurnitureType' },
  box: { type: 'IfcBuildingElementProxy', label: 'Box', typed: 'IfcBuildingElementProxyType' },
} as const;
export type KindName = keyof typeof KINDS;
export const KIND_NAMES = namesIn(KINDS);

/** The measures a new element has where nothing else is said. */
export const DEFAULTS: Readonly<Record<KindName, Readonly<Record<string, number>>>> = {
  wall: { Thickness: 0.2, Height: 3 },
  door: { Width: 0.9, Height: 2.1, Sill: 0 },
  window: { Width: 1.2, Height: 1.2, Sill: 0.9 },
  slab: { Thickness: 0.2 },
  roof: { Length: 8, Span: 6, Rise: 2, Thickness: 0.2 },
  column: { Width: 0.3, Depth: 0.3, Height: 3 },
  beam: { Width: 0.2, Depth: 0.3, Level: 2.85 },
  stair: { Width: 1, Steps: 16, Riser: 0.1875, Tread: 0.27 },
  space: { Height: 2.7 },
  furniture: { Width: 1.6, Depth: 0.8, Height: 0.75 },
  box: { Width: 1, Depth: 1, Height: 1 },
};
/** The kind an element would be made as here; nothing for an entity the tool makes none of. */
export function kindOf(element: Pick<Element, 'type'>): KindName | undefined {
  const type =
    element.type === 'IfcWallStandardCase'
      ? 'IfcWall'
      : element.type === 'IfcFurnishingElement'
        ? 'IfcFurniture'
        : element.type.replace(/StandardCase$/, '');
  return KIND_NAMES.find(one => KINDS[one].type === type);
}
/** The measures the elements of a kind have, which a type can set for all of its occurrences. */
export const measuresOf = (kind: KindName): string[] =>
  kind === 'roof' ? ['Length', 'Span', 'Rise', 'Thickness'] : Object.keys(DEFAULTS[kind]);
/** Whether an element can be an occurrence of a type: a wall of a type of walls. */
export const fitsType = (element: string, type: string): boolean =>
  element.replace(/StandardCase$/, '').replace('FurnishingElement', 'Furniture') ===
  type.replace(/(?:Type|Style)$/, '');
