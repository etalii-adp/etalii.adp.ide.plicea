/* An IFC model in memory: its entities by their ids, each with its attributes by name, read from a STEP file (step.ts)
   or an ifcXML file (xml.ts). A change sets attributes, makes entities and removes them; the model remembers which, so
   that writing it back changes the text of those alone and leaves the rest of a file as another program wrote it. */
import { schemaOf, type Schema, type SchemaName } from './schema/schema';
import { isList, isRef, isTyped, refsIn, same, type Ref, type Value } from './schema/values';

export type FileForm = 'step' | 'xml';
export interface Entity {
  readonly id: string;
  /** its name as the schema writes it, or as the file does where the schema has none: IfcWall */
  readonly type: string;
  /** its attributes by name; $0, $1 and on where the schema does not know the entity */
  readonly values: Map<string, Value>;
}
export interface Fault {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly line: number;
  readonly id?: string;
}

/* what names an entity to give it a colour or to put it in a layer */
const DRAWS: ReadonlySet<string> = new Set([
  'IfcStyledItem',
  'IfcPresentationLayerAssignment',
  'IfcPresentationLayerWithStyle',
]);
/** An IFC file, read and changed. */
export class Model {
  readonly schema: Schema;
  readonly entities = new Map<string, Entity>();
  readonly faults: Fault[] = [];
  /** what was made, changed and removed since it was read */
  readonly added = new Set<string>();
  readonly changed = new Set<string>();
  readonly removed = new Set<string>();
  /** a STEP file writes 55 as #55; an ifcXML file has i55 */
  private next = 0;
  private counted = false;
  private users: Map<string, Set<string>> | undefined;
  private readonly types = new Map<string, string[]>();
  readonly form: FileForm;
  /** the text it was read from */
  readonly text: string;

  constructor(form: FileForm, schema: SchemaName, text: string) {
    this.form = form;
    this.text = text;

    this.schema = schemaOf(schema);
  }

  /* ---- reading ---- */

  get(id: string | Ref | Value | undefined): Entity | undefined {
    return typeof id === 'string' ? this.entities.get(id) : isRef(id) ? this.entities.get(id.ref) : undefined;
  }
  is(entity: Entity | undefined, kind: string): boolean {
    return !!entity && this.schema.is(entity.type, kind);
  }
  value(entity: Entity | undefined, attribute: string): Value {
    return entity?.values.get(attribute) ?? null;
  }
  /** The entity an attribute names. */
  one(entity: Entity | undefined, attribute: string): Entity | undefined {
    return this.get(this.value(entity, attribute));
  }
  /** The entities a list names, those that are there. */
  many(entity: Entity | undefined, attribute: string): Entity[] {
    const value = this.value(entity, attribute);
    return (isList(value) ? value : [value]).flatMap(one => this.get(one) ?? []);
  }
  words(entity: Entity | undefined, attribute: string): string {
    const value = plain(this.value(entity, attribute));
    return typeof value === 'string' ? value : '';
  }
  number(entity: Entity | undefined, attribute: string): number | undefined {
    const value = plain(this.value(entity, attribute));
    return typeof value === 'number' ? value : undefined;
  }
  numbers(entity: Entity | undefined, attribute: string): number[] {
    const value = this.value(entity, attribute);
    return isList(value) ? value.filter((one): one is number => typeof one === 'number') : [];
  }
  /** Every entity of a kind, those that inherit from it included, in the order of the file. */
  all(kind: string): Entity[] {
    if (!this.types.size) {
      for (const one of this.entities.values()) {
        const listed = this.types.get(one.type);
        if (listed) {
          listed.push(one.id);
        } else {
          this.types.set(one.type, [one.id]);
        }
      }
    }
    return [...this.types]
      .filter(([type]) => this.schema.is(type, kind))
      .flatMap(([, ids]) => ids)
      .flatMap(id => this.entities.get(id) ?? []);
  }
  first(kind: string): Entity | undefined {
    return this.all(kind)[0];
  }
  /** The entities that name an entity in an attribute, of a kind where one is given. */
  usersOf(id: string, kind?: string): Entity[] {
    const found = [...(this.usedBy().get(id) ?? [])].flatMap(user => this.entities.get(user) ?? []);
    return kind ? found.filter(one => this.schema.is(one.type, kind)) : found;
  }
  private usedBy(): Map<string, Set<string>> {
    if (!this.users) {
      this.users = new Map();
      for (const entity of this.entities.values()) {
        this.link(entity.id, entity.values.values());
      }
    }
    return this.users;
  }
  private link(user: string, values: Iterable<Value>): void {
    const users = this.users;
    if (!users) {
      return;
    }
    for (const value of values) {
      refsIn(value, id => {
        const known = users.get(id);
        if (known) {
          known.add(user);
        } else {
          users.set(id, new Set([user]));
        }
      });
    }
  }
  private unlink(user: string, values: Iterable<Value>): void {
    for (const value of values) {
      refsIn(value, id => {
        this.users?.get(id)?.delete(user);
      });
    }
  }

  /* ---- changing ---- */

  /** Where the ids of new entities start: past the last one, or further on where others change the file too. */
  startAt(least: number): void {
    this.next = Math.max(this.next, least);
  }
  /** The largest number an id of the file has. */
  last(): number {
    let most = 0;
    for (const id of this.entities.keys()) {
      const number = Number(id.slice(id.search(/\d/)) || 0);
      most = number < 2 ** 40 ? Math.max(most, number) : most;
    }
    return most;
  }
  /** Reads an entity in, as the file has it. */
  take(entity: Entity): void {
    this.entities.set(entity.id, entity);
  }
  /* counts from the largest id the file came with, one that was removed since included: no id is given twice */
  private count(): void {
    if (!this.counted) {
      this.counted = true;
      this.next = Math.max(this.next, this.last());
    }
  }
  /** Makes an entity; what is not said is null, and a star where the format works it out. */
  create(type: string, values: Readonly<Record<string, Value | undefined>>): Ref {
    this.count();
    this.next++;
    const id = this.form === 'xml' ? `i${this.next}` : String(this.next);
    const known = this.schema.attributes(type) ?? [];
    const held = new Map<string, Value>();
    for (const attribute of known) {
      const said = values[attribute.name];
      held.set(
        attribute.name,
        said ?? (this.schema.isDerived(type, attribute.name) ? { derived: true as const } : null),
      );
    }
    const entity = { id, type, values: held };
    this.entities.set(id, entity);
    this.types.clear();
    this.link(id, held.values());
    this.added.add(id);
    return { ref: id };
  }
  set(entity: Entity, attribute: string, value: Value): void {
    const was = entity.values.get(attribute) ?? null;
    if (same(was, value)) {
      return;
    }
    /* the users are linked by all values of an entity, since one may be named by two of them */
    this.unlink(entity.id, entity.values.values());
    entity.values.set(attribute, value);
    this.link(entity.id, entity.values.values());
    if (!this.added.has(entity.id)) {
      this.changed.add(entity.id);
    }
  }
  private drop(id: string): void {
    const entity = this.entities.get(id);
    if (!entity) {
      return;
    }
    this.usedBy();
    this.count();
    this.unlink(id, entity.values.values());
    this.entities.delete(id);
    this.types.clear();
    this.changed.delete(id);
    if (!this.added.delete(id)) {
      this.removed.add(id);
    }
  }
  /** Removes an entity: what names it no longer does, a relation that then relates nothing goes with it, and so does
      what only it used, as its shape. */
  remove(id: string): void {
    const entity = this.entities.get(id);
    if (!entity) {
      return;
    }
    const users = this.usersOf(id);
    const used = new Set<string>();
    for (const value of entity.values.values()) {
      refsIn(value, one => used.add(one));
    }
    this.drop(id);
    for (const user of users) {
      if (this.entities.has(user.id)) {
        this.forget(user, id);
      }
    }
    this.sweep(used);
  }
  private forget(user: Entity, id: string): void {
    for (const [name, value] of [...user.values]) {
      if (isRef(value) && value.ref === id) {
        const attribute = this.schema.attribute(user.type, name);
        if (attribute?.optional && !this.schema.is(user.type, 'IfcStyledItem')) {
          this.set(user, name, null);
        } else {
          this.remove(user.id);
          return;
        }
      } else if (isList(value) && value.some(one => isRef(one) && one.ref === id)) {
        const rest = value.filter(one => !isRef(one) || one.ref !== id);
        if (rest.length) {
          this.set(user, name, rest);
        } else if (this.schema.attribute(user.type, name)?.optional) {
          this.set(user, name, null);
        } else {
          this.remove(user.id);
          return;
        }
      }
    }
  }
  /** Removes what nothing names any more, of some entities and of what they name; what has an identity of its own (an
      element, a type, a property set) stays, except a property set that belonged to what went. */
  sweep(ids: Iterable<string>): void {
    const left = [...ids];
    for (let id = left.pop(); id !== undefined; id = left.pop()) {
      const entity = this.entities.get(id);
      if (!entity) {
        continue;
      }
      /* what only says how something is drawn does not keep it */
      const users = this.usersOf(id);
      if (users.some(one => !DRAWS.has(one.type))) {
        continue;
      }
      const rooted = this.schema.is(entity.type, 'IfcRoot') || !this.schema.has(entity.type);
      if (rooted && !this.schema.is(entity.type, 'IfcPropertySet')) {
        continue;
      }
      for (const value of entity.values.values()) {
        refsIn(value, one => left.push(one));
      }
      this.drop(id);
      for (const user of users) {
        if (this.entities.has(user.id)) {
          this.forget(user, id);
        }
      }
    }
  }
}

/** What a value says without the name of its type. */
export const plain = (value: Value): Value => (isTyped(value) ? plain(value.value) : value);
