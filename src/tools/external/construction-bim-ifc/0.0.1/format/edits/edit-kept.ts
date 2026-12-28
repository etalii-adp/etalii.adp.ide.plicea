/* Changing what a model keeps beside its elements: types, parameters, properties and materials. */
import { EditShapes } from './edit-shapes';
import {
  FORMULAS,
  isParameterName,
  namesIn,
  PARAMETERS,
  parametersOf,
  renamedIn,
  STOREY_HEIGHT,
  writeFormula,
  writeParameter,
} from '../shapes/formulas';
import { fitsType, KIND_NAMES, KINDS, measuresOf, type KindName } from '../schema/kinds';
import type { Entity } from '../model';
import { paint, paintMaterial } from '../shapes/paint';
import { rooted } from '../shapes/placing';
import { propertySetsOf, removeProperty, setProperty, type Said } from '../properties';
import { bodyOf, type Look } from '../shapes/shapes';
import { ref, word } from '../schema/values';

/** The changes of types, parameters, properties and materials. */
export abstract class EditKept extends EditShapes {
  addType(kind: KindName, name: string): string {
    const type = KINDS[kind].typed;
    if (
      !this.model.schema.has(type) ||
      (this.model.schema.name === 'IFC2X3' && (kind === 'door' || kind === 'window'))
    ) {
      throw new Error(`${this.model.schema.name} has no ${type}.`);
    }
    if (!name.trim()) {
      throw new Error('A type has a name.');
    }
    const made = rooted(this.model, type, {
      Name: name.trim(),
      PredefinedType: word('NOTDEFINED'),
      OperationType: word('NOTDEFINED'),
      PartitioningType: word('NOTDEFINED'),
      AssemblyPlace: word('NOTDEFINED'),
    });
    rooted(this.model, 'IfcRelDeclares', { RelatingContext: ref(this.project().id), RelatedDefinitions: [made] });
    return made.ref;
  }
  type(id: string): Entity {
    const found = this.entity(id);
    if (!this.model.is(found, 'IfcTypeObject')) {
      throw new Error(`${id} is no type.`);
    }
    return found;
  }
  /** Makes elements occurrences of a type, or of none. */
  assignType(ids: readonly string[], type: string | undefined): void {
    const to = type === undefined ? undefined : this.type(type);
    for (const id of ids) {
      const entity = this.entity(id);
      if (to && !fitsType(entity.type, to.type)) {
        throw new Error(`${entity.type} cannot be of the type ${this.model.words(to, 'Name')}, which is ${to.type}.`);
      }
      for (const relation of this.model.usersOf(id, 'IfcRelDefinesByType')) {
        this.leave(relation, 'RelatedObjects', entity);
      }
    }
    if (!to || !ids.length) {
      return;
    }
    const had = this.model
      .usersOf(to.id, 'IfcRelDefinesByType')
      .find(one => this.model.one(one, 'RelatingType') === to);
    if (had && !this.shared) {
      this.model.set(had, 'RelatedObjects', [
        ...this.model.many(had, 'RelatedObjects').map(one => ref(one.id)),
        ...ids.map(ref),
      ]);
    } else {
      rooted(this.model, 'IfcRelDefinesByType', { RelatedObjects: ids.map(ref), RelatingType: ref(to.id) });
    }
  }
  /** Sets a measure every occurrence of a type has, as a number or a formula, or takes it away. */
  setTypeMeasure(id: string, measure: string, to: number | string | undefined): void {
    const type = this.type(id);
    const kind = KIND_NAMES.find(one => KINDS[one].typed === type.type);
    const known = kind ? measuresOf(kind) : [];
    if (!known.includes(measure)) {
      throw new Error(
        `${this.model.words(type, 'Name')} has no measure ${measure}: ${known.join(', ') || 'none'} are there.`,
      );
    }
    if (to === undefined) {
      writeFormula(this.model, type, measure, undefined);
      return;
    }
    const formula = typeof to === 'number' ? String(to) : this.formula(to);
    if (typeof to === 'number') {
      this.checked(measure, to);
    }
    if (!namesIn(formula).includes(STOREY_HEIGHT)) {
      this.checked(measure, this.workedFor(type, formula));
    }
    writeFormula(this.model, type, measure, formula);
  }
  removeType(id: string): void {
    this.gone(this.type(id).id);
  }
  setParameter(name: string, to: { value?: number; formula?: string; length?: boolean }): void {
    const project = this.project();
    const had = parametersOf(this.model).find(one => one.name === name);
    if (!had && !isParameterName(name)) {
      throw new Error(
        `"${name}" is no name a formula can use: letters, digits and _, starting with a letter, and no function or ${STOREY_HEIGHT}.`,
      );
    }
    const length = to.length ?? had?.length ?? true;
    const formula = to.formula === undefined ? undefined : this.formula(to.formula);
    const value = to.value ?? had?.value ?? 0;
    if (!Number.isFinite(value)) {
      throw new Error(`${name} is a number.`);
    }
    writeParameter(this.model, project, { name, value, length, ...(formula === undefined ? {} : { formula }) });
    if (formula !== undefined) {
      const now = parametersOf(this.model).find(one => one.name === name);
      if (now?.error) {
        throw new Error(`The formula ${formula} cannot be worked out: ${now.error}.`);
      }
    }
  }
  /** Gives a parameter another name, in every formula that uses it too. */
  renameParameter(from: string, to: string): void {
    const project = this.project();
    const all = parametersOf(this.model);
    const one = all.find(other => other.name === from);
    if (!one) {
      throw new Error(`There is no parameter ${from}.`);
    }
    if (from === to) {
      return;
    }
    if (!isParameterName(to) || all.some(other => other.name === to)) {
      throw new Error(`A parameter cannot be called "${to}": the name is taken, or is none a formula can use.`);
    }
    removeProperty(this.model, project, PARAMETERS, from);
    const { error: _error, ...kept } = one;
    writeParameter(this.model, project, { ...kept, name: to });
    for (const other of all) {
      if (other.formula !== undefined && namesIn(other.formula).includes(from)) {
        const { error: _was, ...rest } = other;
        writeParameter(this.model, project, {
          ...rest,
          formula: renamedIn(other.formula, from, to),
          ...(other === one ? { name: to } : {}),
        });
      }
    }
    for (const { object, measure, formula } of this.bound()) {
      if (namesIn(formula).includes(from)) {
        writeFormula(this.model, object, measure, renamedIn(formula, from, to));
      }
    }
  }
  removeParameter(name: string): void {
    const uses = [
      ...parametersOf(this.model)
        .filter(one => one.formula !== undefined && namesIn(one.formula).includes(name))
        .map(one => one.name),
      ...this.bound()
        .filter(one => namesIn(one.formula).includes(name))
        .map(one => this.model.words(one.object, 'Name') || one.object.id),
    ];
    if (uses.length) {
      throw new Error(`${name} is used by ${[...new Set(uses)].slice(0, 5).join(', ')}: change their formulas first.`);
    }
    if (!removeProperty(this.model, this.project(), PARAMETERS, name)) {
      throw new Error(`There is no parameter ${name}.`);
    }
  }
  /* every measure that follows a formula, with the element or the type that says it */
  protected bound(): Array<{ object: Entity; measure: string; formula: string }> {
    const found: Array<{ object: Entity; measure: string; formula: string }> = [];
    for (const set of this.model.all('IfcPropertySet')) {
      if (this.model.words(set, 'Name') !== FORMULAS) {
        continue;
      }
      const objects = this.model
        .usersOf(set.id)
        .flatMap(user =>
          this.model.is(user, 'IfcTypeObject')
            ? [user]
            : this.model.is(user, 'IfcRelDefinesByProperties')
              ? this.model.many(user, 'RelatedObjects')
              : [],
        );
      for (const object of objects) {
        for (const property of propertySetsOf(this.model, object).find(one => one.id === set.id)?.properties ?? []) {
          found.push({ object, measure: property.name, formula: String(property.value ?? '') });
        }
      }
    }
    return found;
  }
  setProperty(id: string, set: string, name: string, value: Said): void {
    if (!set.trim() || !name.trim()) {
      throw new Error('A property has a name, and so has its set.');
    }
    if (set === FORMULAS || set === PARAMETERS) {
      throw new Error(`${set} is kept by its own functions: set a measure or a parameter instead.`);
    }
    setProperty(this.model, this.entity(id), set.trim(), name.trim(), value);
  }
  removeProperty(id: string, set: string, name: string): void {
    if (!removeProperty(this.model, this.entity(id), set, name)) {
      throw new Error(`There is no property ${name} in a set ${set} of ${id}.`);
    }
  }
  addMaterial(name: string, look: Look | undefined): string {
    if (!name.trim()) {
      throw new Error('A material has a name.');
    }
    const made = this.model.create('IfcMaterial', { Name: name.trim() });
    if (look) {
      paintMaterial(this.model, this.entity(made.ref), look);
    }
    return made.ref;
  }
  material(id: string): Entity {
    const found = this.entity(id);
    if (found.type !== 'IfcMaterial') {
      throw new Error(`${id} is no material.`);
    }
    return found;
  }
  colourMaterial(id: string, look: Look): void {
    paintMaterial(this.model, this.material(id), look);
  }
  /** Says what elements or types are made of, or that nothing is said of it. */
  assignMaterial(ids: readonly string[], material: string | undefined): void {
    const to = material === undefined ? undefined : this.material(material);
    for (const id of ids) {
      const entity = this.entity(id);
      for (const relation of this.model.usersOf(id, 'IfcRelAssociatesMaterial')) {
        this.leave(relation, 'RelatedObjects', entity);
      }
    }
    if (!to || !ids.length) {
      return;
    }
    const had = this.model
      .usersOf(to.id, 'IfcRelAssociatesMaterial')
      .find(one => this.model.one(one, 'RelatingMaterial') === to);
    if (had && !this.shared) {
      this.model.set(had, 'RelatedObjects', [
        ...this.model.many(had, 'RelatedObjects').map(one => ref(one.id)),
        ...ids.map(ref),
      ]);
    } else {
      rooted(this.model, 'IfcRelAssociatesMaterial', { RelatedObjects: ids.map(ref), RelatingMaterial: ref(to.id) });
    }
  }
  removeMaterial(id: string): void {
    for (const one of this.model.usersOf(this.material(id).id, 'IfcMaterialDefinitionRepresentation')) {
      this.model.remove(one.id);
    }
    this.model.remove(id);
  }
  /** Gives an element a colour of its own, over the one of its material, or takes it away. */
  colour(id: string, look: Look | undefined): void {
    const entity = this.entity(id);
    const items = this.model.many(bodyOf(this.model, entity), 'Items');
    if (!items.length) {
      throw new Error(`${this.model.words(entity, 'Name') || entity.type} has no shape to colour.`);
    }
    for (const item of items) {
      paint(this.model, item, look);
    }
  }
}
