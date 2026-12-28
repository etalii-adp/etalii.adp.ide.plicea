/* What an element of a file looks like: the faces of its Body, in metres and where it stands, with the colour each part
   has, and with the holes its openings cut. Shapes that are not drawn here (surfaces of splines, mostly) are told apart,
   so that the page can say what is missing. */
import { axesOf, operatorOf } from './curves';
import { itemFaces, moved, type Work } from './faces';
import type { Entity, Model } from '../model';
import { isCuttable, taken, type Face } from './solids';
import { unitsOf } from '../schema/units';
import { IDENTITY, times, within, type Placement, type Vec3 } from './vectors';

export interface Look {
  /** three shares from 0 to 1 */
  readonly colour: Vec3;
  /** 0 is solid, 1 is not to be seen */
  readonly clear: number;
}
export interface Part {
  readonly faces: readonly Face[];
  readonly look?: Look;
}
export interface Shape {
  readonly parts: readonly Part[];
  /** the kinds of shape that are not drawn, as IfcAdvancedBrep */
  readonly missed: readonly string[];
}

/* ---- where things stand ---- */

/** The placement of an element in the model, in the units of the file, by what it is placed relative to. */
export function placeOf(model: Model, placement: Entity | undefined, deep = 0): Placement {
  if (placement?.type !== 'IfcLocalPlacement' || deep > 50) {
    return IDENTITY;
  }
  const own = axesOf(model, model.one(placement, 'RelativePlacement'));
  const around = model.one(placement, 'PlacementRelTo');
  return around ? within(placeOf(model, around, deep + 1), own) : own;
}

/* ---- colours ---- */

function lookOfStyles(model: Model, styles: readonly Entity[]): Look | undefined {
  for (const style of styles) {
    if (style.type === 'IfcPresentationStyleAssignment') {
      const inner = lookOfStyles(model, model.many(style, 'Styles'));
      if (inner) {
        return inner;
      }
    }
    if (style.type === 'IfcSurfaceStyle') {
      const shading = model.many(style, 'Styles').find(one => model.is(one, 'IfcSurfaceStyleShading'));
      const colour = model.one(shading, 'SurfaceColour');
      if (shading && colour) {
        return {
          colour: [
            model.number(colour, 'Red') ?? 0.8,
            model.number(colour, 'Green') ?? 0.8,
            model.number(colour, 'Blue') ?? 0.8,
          ],
          clear: model.number(shading, 'Transparency') ?? 0,
        };
      }
    }
  }
  return undefined;
}
/** The style of an item of a shape. */
const lookOfItem = (model: Model, item: Entity): Look | undefined =>
  lookOfStyles(
    model,
    model.usersOf(item.id, 'IfcStyledItem').flatMap(one => model.many(one, 'Styles')),
  );
/** The materials an element has, itself or by its type. */
export function materialsOf(model: Model, object: Entity | undefined): Entity[] {
  if (!object) {
    return [];
  }
  const found = model
    .usersOf(object.id, 'IfcRelAssociatesMaterial')
    .filter(one => model.many(one, 'RelatedObjects').includes(object))
    .flatMap(one => materialsIn(model, model.one(one, 'RelatingMaterial')));
  return found.length ? found : materialsOf(model, typeOf(model, object));
}
function materialsIn(model: Model, said: Entity | undefined): Entity[] {
  switch (said?.type) {
    case 'IfcMaterial':
      return [said];
    case 'IfcMaterialLayerSetUsage':
      return materialsIn(model, model.one(said, 'ForLayerSet'));
    case 'IfcMaterialProfileSetUsage':
      return materialsIn(model, model.one(said, 'ForProfileSet'));
    case 'IfcMaterialLayerSet':
      return model.many(said, 'MaterialLayers').flatMap(one => model.one(one, 'Material') ?? []);
    case 'IfcMaterialProfileSet':
      return model.many(said, 'MaterialProfiles').flatMap(one => model.one(one, 'Material') ?? []);
    case 'IfcMaterialConstituentSet':
      return model.many(said, 'MaterialConstituents').flatMap(one => model.one(one, 'Material') ?? []);
    case 'IfcMaterialList':
      return model.many(said, 'Materials');
    default:
      return [];
  }
}
/** The colour of a material, where the file says one. */
export function lookOfMaterial(model: Model, material: Entity | undefined): Look | undefined {
  if (!material) {
    return undefined;
  }
  const items = model
    .usersOf(material.id, 'IfcMaterialDefinitionRepresentation')
    .flatMap(one => model.many(one, 'Representations'))
    .flatMap(one => model.many(one, 'Items'));
  return lookOfStyles(
    model,
    items.flatMap(one => model.many(one, 'Styles')),
  );
}
/** The type an element is an occurrence of. */
export const typeOf = (model: Model, object: Entity): Entity | undefined => {
  const relation = model
    .usersOf(object.id, 'IfcRelDefinesByType')
    .find(one => model.many(one, 'RelatedObjects').includes(object));
  return model.one(relation, 'RelatingType');
};
/* the parts of an item, with a colour each where the file says one; a mapped item is another shape, placed */
function partsOf(work: Work, item: Entity, at: Placement, deep = 0): Part[] {
  const { model } = work;
  const look = lookOfItem(model, item);
  if (item.type === 'IfcMappedItem' && deep < 20) {
    const source = model.one(item, 'MappingSource');
    const from = axesOf(model, model.one(source, 'MappingOrigin'));
    const to = within(at, within(operatorOf(model, model.one(item, 'MappingTarget')), from));
    return model
      .many(model.one(source, 'MappedRepresentation'), 'Items')
      .flatMap(one => partsOf(work, one, to, deep + 1))
      .map(part => (part.look || !look ? part : { ...part, look }));
  }
  const faces = itemFaces(work, item);
  if (!faces) {
    work.missed.add(item.type);
    return [];
  }
  return [{ faces: moved(faces, at), ...(look ? { look } : {}) }];
}

/** The representation of an element that is drawn: its Body, or the one that stands for it where it has none. */
export function bodyOf(model: Model, product: Entity): Entity | undefined {
  const all = model.many(model.one(product, 'Representation'), 'Representations');
  const called = (name: string): Entity | undefined =>
    all.find(one => model.words(one, 'RepresentationIdentifier').toLowerCase() === name);
  const [only, more] = all;
  const drawn =
    only &&
    !more &&
    !['axis', 'footprint', 'plan'].includes(model.words(only, 'RepresentationIdentifier').toLowerCase());
  return called('body') ?? called('facetation') ?? called('box') ?? (drawn ? only : undefined);
}
const scaled = (faces: readonly Face[], by: number): Face[] =>
  by === 1 ? [...faces] : faces.map(face => face.map(p => times(p, by)));

const kept = new WeakMap<Model, Map<string, Shape>>();
/** The shape of an element, in metres and where it stands, its openings cut out of it. */
export function shapeOf(model: Model, product: Entity): Shape {
  let known = kept.get(model);
  if (!known) {
    known = new Map();
    kept.set(model, known);
  }
  const had = known.get(product.id);
  if (had) {
    return had;
  }
  const work: Work = { model, missed: new Set() };
  const at = placeOf(model, model.one(product, 'ObjectPlacement'));
  const metres = unitsOf(model).length;
  let parts = model
    .many(bodyOf(model, product), 'Items')
    .flatMap(item => partsOf(work, item, at))
    .map(part => ({ ...part, faces: scaled(part.faces, metres) }));
  for (const relation of model.usersOf(product.id, 'IfcRelVoidsElement')) {
    const opening = model.one(relation, 'RelatedOpeningElement');
    if (model.one(relation, 'RelatingBuildingElement') !== product || !opening) {
      continue;
    }
    const hole = shapeOf(model, opening).parts.flatMap(part => part.faces);
    parts = parts.map(part => (isCuttable(part.faces, hole) ? { ...part, faces: taken(part.faces, hole) } : part));
  }
  const shape = { parts, missed: [...work.missed] };
  known.set(product.id, shape);
  return shape;
}
