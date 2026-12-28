/* The XML form of IFC (.ifcXML), as ISO 10303-28 and the XML schema of IFC4 write it: an element for each entity, with
   its plain values as attributes and what it names inside it, whole or by its id. Files nest an entity where it is
   first named, and turn relations around: a project holds the relation that says what it is made of. Reading gives the
   same entities as a STEP file has.

   Written back, a change touches the top elements of the file that hold a changed entity: each is replaced by its
   entities side by side, which name each other by their ids, and every other element stays as it was. New entities
   come after the last. */
import { elementsOf, readXml, textOf, type XmlElement } from '../../../../libraries/library-xml/0.0.1/public';
import { Model, type Entity } from './model';
import { kindOfValue, valueTypeNamed, type Attribute } from './schema/schema';
import { isList, isRef, refsIn, type Value } from './schema/values';

export const SPACE_IFC4 = 'http://www.buildingsmart-tech.org/ifcXML/IFC4/Add2'; // NOSONAR -- the name of a namespace, which is never opened
export const SPACE_XSI = 'http://www.w3.org/2001/XMLSchema-instance';
export const WRAPPER = '-wrapper';

/** Whether a text is an ifcXML file, or at least XML, by how it starts. */
export const isXml = (text: string): boolean => /^\uFEFF?\s*</.test(text);

/* What an entity says of the relations that name it, each with the attribute of the relation that does: a file nests the
   relation there and leaves that attribute out. */
const TURNED: Readonly<Record<string, readonly string[]>> = {
  IsDecomposedBy: ['RelatingObject'],
  Decomposes: ['RelatedObjects'],
  IsNestedBy: ['RelatingObject'],
  Nests: ['RelatedObjects'],
  Declares: ['RelatingContext'],
  HasContext: ['RelatedDefinitions'],
  ContainsElements: ['RelatingStructure'],
  ContainedInStructure: ['RelatedElements'],
  ReferencesElements: ['RelatingStructure'],
  ReferencedInStructures: ['RelatedElements'],
  HasOpenings: ['RelatingBuildingElement'],
  VoidsElements: ['RelatedOpeningElement'],
  HasFillings: ['RelatingOpeningElement'],
  FillsVoids: ['RelatedBuildingElement'],
  HasProjections: ['RelatingElement'],
  HasCoverings: ['RelatingBuildingElement'],
  ConnectedTo: ['RelatingElement'],
  ConnectedFrom: ['RelatedElement'],
  BoundedBy: ['RelatingSpace'],
  ProvidesBoundaries: ['RelatedBuildingElement'],
  IsDefinedBy: ['RelatedObjects'],
  IsTypedBy: ['RelatedObjects'],
  Types: ['RelatingType'],
  ObjectTypeOf: ['RelatingType'],
  DefinesOccurrence: ['RelatingPropertyDefinition'],
  HasAssociations: ['RelatedObjects'],
  AssociatedTo: ['RelatingMaterial'],
  HasAssignments: ['RelatedObjects'],
  IsGroupedBy: ['RelatingGroup'],
  HasPorts: ['RelatedElement'],
  HasControlElements: ['RelatingFlowElement'],
  StyledByItem: ['Item'],
  LayerAssignment: ['AssignedItems'],
  LayerAssignments: ['AssignedItems'],
  HasProperties: ['Material', 'ProfileDefinition'],
  HasRepresentation: ['RepresentedMaterial'],
  HasSubContexts: ['ParentContext'],
  HasCoordinateOperation: ['SourceCRS'],
  HasColours: ['MappedTo'],
  HasTextures: ['MappedTo'],
  ForLayerSet: ['ForLayerSet'],
};

interface Block {
  readonly start: number;
  readonly end: number;
  readonly ids: string[];
}
export interface Written {
  readonly blocks: Block[];
  /* the prefix the file gives the names of IFC, with its colon, and what it calls the namespace of nil and type */
  readonly prefix: string;
  readonly xsi: string;
  readonly root: XmlElement | undefined;
}
const writtenAs = new WeakMap<Model, Written>();
/* how the XML a model was read from is written */
export const writtenFormOf = (model: Model): Written | undefined => writtenAs.get(model);
const linesOf = new WeakMap<Model, Map<string, number>>();
const local = (name: string): string => name.slice(name.indexOf(':') + 1);

/* reads the elements of a file into a model */
class XmlReader {
  readonly ids = new Set<string>();
  readonly lines = new Map<string, number>();
  private unnamed = 0;
  private block: string[] = [];
  private readonly model: Model;

  constructor(model: Model) {
    this.model = model;
  }

  collect(element: XmlElement): void {
    for (const one of element.attributes) {
      if (one.name === 'id') {
        this.ids.add(one.value);
      }
    }
    for (const child of elementsOf(element)) {
      this.collect(child);
    }
  }
  top(element: XmlElement): string[] {
    this.block = [];
    this.entity(element);
    return this.block;
  }
  private fault(message: string, element: XmlElement, severity: 'error' | 'warning' = 'error'): void {
    if (this.model.faults.length < 200) {
      this.model.faults.push({ severity, message, line: element.line });
    }
  }
  private entity(element: XmlElement, declared = ''): Value {
    const of = (name: string): string | undefined => element.attributes.find(one => local(one.name) === name)?.value;
    const named = element.attributes.find(one => one.name === 'ref' || one.name === 'href')?.value;
    if (named !== undefined) {
      return { ref: named.replace(/^#/, '') };
    }
    const inside = elementsOf(element);
    if (!element.local.startsWith('Ifc')) {
      if (of('nil') === 'true') {
        return null;
      }
      /* an attribute that holds its entity as an element of its own */
      const [first] = inside;
      if (first?.local.startsWith('Ifc') && !element.attributes.some(one => !one.name.includes(':'))) {
        return this.entity(first);
      }
    }
    const said = element.attributes.find(one => local(one.name) === 'type' && one.name.includes(':'))?.value;
    const type = said ? local(said) : element.local.startsWith('Ifc') ? element.local : declared;
    if (!this.model.schema.has(type)) {
      this.fault(`${type || element.name} is no entity of ${this.model.schema.name}`, element, 'warning');
    }
    const id = element.attributes.find(one => one.name === 'id')?.value ?? this.name();
    if (this.model.entities.has(id)) {
      this.fault(`The id ${id} is there twice`, element);
      return { ref: id };
    }
    const attributes = this.model.schema.attributes(type) ?? [];
    const values = new Map<string, Value>(
      attributes.map(one => [
        one.name,
        this.model.schema.isDerived(type, one.name) ? { derived: true as const } : null,
      ]),
    );
    const entity: Entity = { id, type, values };
    this.model.take(entity);
    this.block.push(id);
    this.lines.set(id, element.line);
    for (const one of element.attributes) {
      if (!one.name.includes(':') && !['id', 'pos', 'path', 'xmlns'].includes(one.name)) {
        const attribute = attributes.find(known => known.name === one.name);
        values.set(one.name, attribute ? this.plainValue(one.value, attribute, element, type) : one.value);
      }
    }
    for (const child of inside) {
      const attribute = attributes.find(known => known.name === child.local);
      if (attribute) {
        values.set(child.local, this.attribute(child, attribute, type));
      } else {
        this.turned(child, entity);
      }
    }
    return { ref: id };
  }
  private name(): string {
    let id: string;
    do {
      id = `_${++this.unnamed}`;
    } while (this.ids.has(id));
    return id;
  }
  private plainValue(said: string, { kind, lists, entity }: Attribute, element: XmlElement, type: string): Value {
    if (!lists) {
      return this.simple(said, kind, element);
    }
    const all = said
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(one => this.simple(one, kind, element));
    if (lists < 2 || entity) {
      return all;
    }
    /* lists of lists are written as one, of the two or three numbers a point or a triangle has */
    const each = type.endsWith('2D') ? 2 : 3;
    return Array.from({ length: Math.ceil(all.length / each) }, (_one, at) => all.slice(at * each, (at + 1) * each));
  }
  private simple(said: string, kind: string, element: XmlElement): Value {
    switch (kind) {
      case 'r':
      case 'i': {
        const number = Number(said);
        if (!said.trim() || !Number.isFinite(number)) {
          this.fault(`"${said}" is no number`, element);
          return null;
        }
        return number;
      }
      case 'b':
      case 'l':
        return said === 'true' || said === '1' ? true : said === 'unknown' ? { word: 'U' } : false;
      case 'e':
        return { word: said.toUpperCase() };
      case 'x':
        return { bytes: said };
      default:
        return said;
    }
  }
  /* one of what a list or a choice holds: a value that says its type, a list in a list, or an entity */
  private held(element: XmlElement, attribute: Attribute): Value {
    if (element.local.startsWith('Seq-')) {
      return elementsOf(element).map(one => this.held(one, attribute));
    }
    if (element.local.endsWith(WRAPPER)) {
      const type = valueTypeNamed(element.local.slice(0, -WRAPPER.length));
      const kind = kindOfValue(type);
      const said = textOf(element);
      if (attribute.kind !== 'v' && attribute.kind !== 'm') {
        return this.simple(said, attribute.kind, element);
      }
      const several = type === 'IfcArcIndex' || type === 'IfcLineIndex' || type === 'IfcCompoundPlaneAngleMeasure';
      return {
        type,
        value: several
          ? said
              .trim()
              .split(/\s+/)
              .map(one => this.simple(one, kind, element))
          : this.simple(said, kind, element),
      };
    }
    return this.entity(element, attribute.entity);
  }
  private attribute(element: XmlElement, attribute: Attribute, type: string): Value {
    const inside = elementsOf(element);
    if (attribute.lists) {
      return inside.length || !textOf(element).trim()
        ? inside.map(one => this.held(one, attribute))
        : this.plainValue(textOf(element), attribute, element, type);
    }
    if (attribute.kind === '>') {
      return this.entity(element, attribute.entity);
    }
    if (attribute.kind === 'v' || attribute.kind === 'm') {
      const [first] = inside;
      return first ? this.held(first, attribute) : this.entity(element);
    }
    return this.plainValue(textOf(element), attribute, element, type);
  }
  /* what is nested the other way around: the relations that name the entity they stand in */
  private turned(element: XmlElement, entity: Entity): void {
    const names = TURNED[element.local];
    if (!names) {
      this.fault(`${entity.type} has no ${element.local}`, element, 'warning');
      return;
    }
    const inside = elementsOf(element);
    const held = element.attributes.some(one => !one.name.includes(':')) ? [element] : inside;
    for (const one of held) {
      const relation = this.model.get(this.entity(one));
      if (!relation) {
        continue;
      }
      const attributes = this.model.schema.attributes(relation.type) ?? [];
      const attribute = attributes.find(known => names.includes(known.name));
      if (attribute) {
        const was = relation.values.get(attribute.name) ?? null;
        const me = { ref: entity.id };
        relation.values.set(
          attribute.name,
          attribute.lists
            ? [...(isList(was) ? was.filter(other => !isRef(other) || other.ref !== entity.id) : []), me]
            : me,
        );
      }
    }
  }
}

/** Reads an ifcXML file. It never throws: what cannot be read is a fault of the model, on its line. */
export function readIfcXml(text: string): Model {
  const { root, fault } = readXml(text);
  const space = root?.namespace ?? '';
  const model = new Model('xml', /ifc4x[0-9]/i.test(space) ? 'IFC4X3' : 'IFC4', text);
  const lines = new Map<string, number>();
  linesOf.set(model, lines);
  writtenAs.set(model, { blocks: [], prefix: '', xsi: 'xsi', root });
  if (fault) {
    model.faults.push({ severity: 'error', message: fault.message, line: fault.line });
    return model;
  }
  if (!root) {
    return model;
  }
  if (root.local === 'iso_10303_28' || /IFC2x3/i.test(space)) {
    model.faults.push({
      severity: 'error',
      message: 'This is ifcXML of IFC2x3, which is not read here: save it as ifcXML of IFC4, or as an .ifc file',
      line: root.line,
    });
    return model;
  }
  if (root.local !== 'ifcXML' && root.local !== 'uos') {
    model.faults.push({
      severity: 'error',
      message: `This is no ifcXML file: its first element is ${root.name}, and not ifcXML`,
      line: root.line,
    });
    return model;
  }
  const reader = new XmlReader(model);
  reader.collect(root);
  const tops = elementsOf(root)
    .flatMap(one => (one.local === 'uos' ? elementsOf(one) : [one]))
    .filter(one => one.local.startsWith('Ifc'));
  const blocks = tops.map(one => ({ start: one.span.start, end: one.span.end, ids: reader.top(one) }));
  for (const [id, line] of reader.lines) {
    lines.set(id, line);
  }
  const first = tops[0]?.name ?? root.name;
  writtenAs.set(model, {
    blocks,
    prefix: first.includes(':') ? first.slice(0, first.indexOf(':') + 1) : '',
    xsi: root.attributes.find(one => one.name.startsWith('xmlns:') && one.value === SPACE_XSI)?.name.slice(6) ?? 'xsi',
    root,
  });
  for (const entity of model.entities.values()) {
    for (const value of entity.values.values()) {
      refsIn(value, id => {
        if (!model.entities.has(id) && model.faults.length < 200) {
          model.faults.push({
            severity: 'error',
            message: `${entity.type} ${entity.id} names ${id}, which is not there`,
            line: lines.get(entity.id) ?? 1,
            id: entity.id,
          });
        }
      });
    }
  }
  return model;
}
/** The line an entity of an ifcXML file starts on. */
export const xmlLine = (model: Model, id: string): number | undefined => linesOf.get(model)?.get(id);
