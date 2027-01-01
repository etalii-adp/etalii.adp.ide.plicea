/* What every change of a model starts from: finding what is meant, saying what belongs to what, and working out a
   formula. What cannot be done is thrown, in words. */
import { elementOf, isShown, storeysOf, type Element } from '../elements';
import { ELEVATION, namesFor, parametersOf, worked } from '../shapes/formulas';
import { storeyOf } from '../shapes/frames';
import type { Entity, Model } from '../model';
import { frameOf, rooted, setFrame } from '../shapes/placing';
import { ref, word } from '../schema/values';
import type { Vec2 } from '../shapes/vectors';
import { setLength } from '../write';

export const EPS = 1e-4;
export const positive: ReadonlySet<string> = new Set([
  'Length',
  'Thickness',
  'Height',
  'Width',
  'Depth',
  'Diameter',
  'Span',
  'Riser',
  'Tread',
  'Steps',
]);

export const why = (error: unknown): string => (error instanceof Error ? error.message : String(error));
export const said = (metres: number): string => String(Math.round(metres * 1000) / 1000);

/** What the changes of a model share. */
export abstract class EditBase {
  /* where walls began and ended that were changed: whatever wall meets them there is cut again */
  protected readonly corners: Vec2[] = [];
  readonly model: Model;
  /** whether others change the file at the same time: relations are then made anew instead of made longer */
  protected readonly shared: boolean;

  constructor(model: Model, shared = false) {
    this.model = model;
    this.shared = shared;
  }

  entity(id: string): Entity {
    const found = this.model.get(id);
    if (!found) {
      throw new Error(`Nothing in the model has the id ${id}.`);
    }
    return found;
  }
  /* what a property or a material can be said of: an element, a space, a storey, a type, the project, and no point,
     direction or other part of a shape */
  object(id: string): Entity {
    const found = this.entity(id);
    if (!this.model.is(found, 'IfcObjectDefinition')) {
      throw new Error(
        `${id} is an ${found.type}, a part of how something is drawn or written: name an element, a storey or a type.`,
      );
    }
    return found;
  }
  element(id: string): Element {
    const entity = this.entity(id);
    if (!isShown(this.model, entity)) {
      throw new Error(`${id} is ${entity.type}, which is no element of the building.`);
    }
    return elementOf(this.model, entity);
  }
  project(): Entity {
    const found = this.model.first('IfcProject');
    if (!found) {
      throw new Error('The file has no IfcProject, so nothing can be added to it.');
    }
    return found;
  }
  /** The storey that is named, or the lowest one, which is made with its building where there is none. */
  storey(id?: string): Entity {
    if (id) {
      const found = this.entity(id);
      if (!this.model.is(found, 'IfcSpatialStructureElement')) {
        throw new Error(`${id} is no storey.`);
      }
      return found;
    }
    const [lowest] = storeysOf(this.model);
    return this.entity(lowest?.id ?? this.addStorey('Ground floor', 0));
  }
  protected around(type: 'IfcSite' | 'IfcBuilding', name: string, over: Entity): Entity {
    const had = this.model.first(type);
    if (had) {
      return had;
    }
    const made = this.entity(rooted(this.model, type, { Name: name, CompositionType: word('ELEMENT') }).ref);
    setFrame(this.model, made, frameOf(this.model, over), over);
    this.aggregate(over, made.id);
    return made;
  }
  /* says that something is a part of something else */
  protected aggregate(whole: Entity, part: string): void {
    const had = this.model
      .usersOf(whole.id, 'IfcRelAggregates')
      .find(one => this.model.one(one, 'RelatingObject') === whole);
    if (had && !this.shared) {
      this.model.set(had, 'RelatedObjects', [
        ...this.model.many(had, 'RelatedObjects').map(one => ref(one.id)),
        ref(part),
      ]);
    } else {
      rooted(this.model, 'IfcRelAggregates', { RelatingObject: ref(whole.id), RelatedObjects: [ref(part)] });
    }
  }
  protected contain(storey: Entity, id: string): void {
    const object = this.entity(id);
    if (this.model.is(object, 'IfcSpace')) {
      this.aggregate(storey, id);
      return;
    }
    const had = this.model
      .usersOf(storey.id, 'IfcRelContainedInSpatialStructure')
      .find(one => this.model.one(one, 'RelatingStructure') === storey);
    if (had && !this.shared) {
      this.model.set(had, 'RelatedElements', [
        ...this.model.many(had, 'RelatedElements').map(one => ref(one.id)),
        ref(id),
      ]);
    } else {
      rooted(this.model, 'IfcRelContainedInSpatialStructure', {
        RelatedElements: [ref(id)],
        RelatingStructure: ref(storey.id),
      });
    }
  }
  protected checked(measure: string, value: number): void {
    if (!Number.isFinite(value) || Math.abs(value) > 1e5) {
      throw new Error(`${measure} is no length a building has: ${value}.`);
    }
    if (positive.has(measure) && value < 0.001) {
      throw new Error(`${measure} has to be more than zero, and would be ${value}.`);
    }
    if (measure === 'Steps' && (!Number.isInteger(value) || value > 200)) {
      throw new Error(`Steps is a whole number up to 200, and would be ${value}.`);
    }
  }
  protected formula(said: string): string {
    const formula = said.trim().replace(/^=/, '').trim();
    if (!formula) {
      throw new Error('A formula says something after its =.');
    }
    return formula;
  }
  protected storeyHeight(entity: Entity): number | undefined {
    const storey = storeyOf(this.model, entity);
    return storeysOf(this.model).find(one => one.id === storey?.id)?.height;
  }
  protected workedFor(entity: Entity, formula: string): number {
    try {
      return worked(formula, namesFor(parametersOf(this.model), this.storeyHeight(entity)));
    } catch (error) {
      throw new Error(`The formula ${formula} cannot be worked out: ${why(error)}.`, { cause: error });
    }
  }
  /* takes an entity out of the list of a relation, and the relation away with the last */
  protected leave(relation: Entity, attribute: string, entity: Entity): void {
    const listed = this.model.many(relation, attribute);
    if (!listed.includes(entity)) {
      return;
    }
    const rest = listed.filter(one => one !== entity);
    if (rest.length) {
      this.model.set(
        relation,
        attribute,
        rest.map(one => ref(one.id)),
      );
    } else {
      this.model.remove(relation.id);
    }
  }
  protected outOf(entity: Entity): void {
    for (const [kind, attribute] of [
      ['IfcRelContainedInSpatialStructure', 'RelatedElements'],
      ['IfcRelAggregates', 'RelatedObjects'],
    ] as const) {
      for (const relation of this.model.usersOf(entity.id, kind)) {
        this.leave(relation, attribute, entity);
      }
    }
  }
  addStorey(name: string, elevation: number): string {
    const project = this.project();
    const site = this.around('IfcSite', 'Site', project);
    const building = this.around('IfcBuilding', 'Building', site);
    const made = this.entity(
      rooted(this.model, 'IfcBuildingStorey', { Name: name.trim() || 'Storey', CompositionType: word('ELEMENT') }).ref,
    );
    const frame = frameOf(this.model, building);
    setFrame(this.model, made, { ...frame, o: [frame.o[0], frame.o[1], elevation] }, building);
    setLength(this.model, made, ELEVATION, elevation);
    this.aggregate(building, made.id);
    return made.id;
  }
  protected gone(id: string): void {
    const sets = this.model
      .usersOf(id, 'IfcRelDefinesByProperties')
      .flatMap(one => this.model.many(one, 'RelatingPropertyDefinition'))
      .map(one => one.id);
    this.model.remove(id);
    this.model.sweep(sets);
  }
  rename(id: string, name: string): void {
    this.model.set(this.entity(id), 'Name', name.trim() || null);
  }
  describe(id: string, description: string): void {
    this.model.set(this.entity(id), 'Description', description.trim() || null);
  }
}
