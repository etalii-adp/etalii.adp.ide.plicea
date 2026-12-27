/* The XML form of IFC (.ifcXML), as ISO 10303-28 and the XML schema of IFC4 write it: an element for each entity, with
   its plain values as attributes and what it names inside it, whole or by its id. Files nest an entity where it is
   first named, and turn relations around: a project holds the relation that says what it is made of. Reading gives the
   same entities as a STEP file has.

   Written back, a change touches the top elements of the file that hold a changed entity: each is replaced by its
   entities side by side, which name each other by their ids, and every other element stays as it was. New entities
   come after the last. */
import {
  applied,
  elementsOf,
  escaped,
  readXml,
  textOf,
  type Splice,
  type XmlElement,
} from '../../../../libraries/library-xml/0.0.1/public';
import { Model, type Entity } from './model';
import { kindOfValue, valueTypeNamed, type Attribute } from './schema';
import { isBytes, isDerived, isList, isRef, isTyped, isWord, refsIn, tidy, type Value } from './values';

const SPACE_IFC4 = 'http://www.buildingsmart-tech.org/ifcXML/IFC4/Add2';
const SPACE_XSI = 'http://www.w3.org/2001/XMLSchema-instance';
const WRAPPER = '-wrapper';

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
interface Written {
  readonly blocks: Block[];
  /* the prefix the file gives the names of IFC, with its colon, and what it calls the namespace of nil and type */
  readonly prefix: string;
  readonly xsi: string;
  readonly root: XmlElement | undefined;
}
const writtenAs = new WeakMap<Model, Written>();
const linesOf = new WeakMap<Model, Map<string, number>>();
const local = (name: string): string => name.slice(name.indexOf(':') + 1);

/* reads the elements of a file into a model */
class XmlReader {
  readonly ids = new Set<string>();
  readonly lines = new Map<string, number>();
  private unnamed = 0;
  private block: string[] = [];
  constructor(private readonly model: Model) {}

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

/* ---- writing ---- */

const simpleSaid = (value: Value): string =>
  typeof value === 'number'
    ? String(tidy(value))
    : typeof value === 'boolean'
      ? String(value)
      : typeof value === 'string'
        ? value
        : isWord(value)
          ? value.word === 'U'
            ? 'unknown'
            : value.word.toLowerCase()
          : isBytes(value)
            ? value.bytes
            : isList(value)
              ? value.map(simpleSaid).join(' ')
              : '';
const isSimple = (value: Value): boolean =>
  isList(value)
    ? value.length > 0 && value.every(one => typeof one === 'number' || (isList(one) && isSimple(one)))
    : typeof value !== 'object' || isWord(value) || isBytes(value);
/* an attribute keeps a line end only as a code */
const inAttribute = (said: string): string =>
  escaped(said).replace(/\r/g, '&#13;').replace(/\n/g, '&#10;').replace(/\t/g, '&#9;');

/* an entity as an element that names the others by their ids */
function elementOf(model: Model, entity: Entity, prefix: string, xsi: string, indent: string, eol: string): string {
  const named = (value: Value, tag: string, typed: boolean): string => {
    const id = isRef(value) ? value.ref : '';
    const type = typed ? ` ${xsi}:type="${prefix}${model.get(id)?.type ?? ''}"` : '';
    return `<${tag}${type} ${xsi}:nil="true" ref="${escaped(id)}"/>`;
  };
  const held = (value: Value): string => {
    if (isList(value)) {
      return `<${prefix}Seq-wrapper>${value.map(held).join('')}</${prefix}Seq-wrapper>`;
    }
    if (isRef(value)) {
      return named(value, prefix + (model.get(value)?.type ?? 'IfcRoot'), false);
    }
    const type = isTyped(value) ? value.type : typeof value === 'number' ? 'IfcReal' : 'IfcLabel';
    const tag = `${prefix}${type}${WRAPPER}`;
    return `<${tag}>${escaped(simpleSaid(isTyped(value) ? value.value : value))}</${tag}>`;
  };
  const attributes: string[] = [`id="${escaped(entity.id)}"`];
  const children: string[] = [];
  for (const [name, value] of entity.values) {
    if (value === null || isDerived(value)) {
      continue;
    }
    if (isSimple(value)) {
      attributes.push(`${name}="${inAttribute(simpleSaid(value))}"`);
      continue;
    }
    const tag = prefix + name;
    const known = model.schema.attribute(entity.type, name);
    if (isRef(value) && known?.kind === '>') {
      children.push(named(value, tag, true));
    } else {
      const inside = isList(value) ? value : [value];
      children.push(`<${tag}>${inside.map(held).join('')}</${tag}>`);
    }
  }
  const open = `<${prefix}${entity.type} ${attributes.join(' ')}`;
  return children.length
    ? `${open}>${eol}${children.map(one => `${indent}${indent}${one}${eol}`).join('')}${indent}</${prefix}${entity.type}>`
    : `${open}/>`;
}

/** The text of an ifcXML file with what changed in its model. */
export function writeXml(model: Model): string {
  const text = model.text;
  const as = writtenAs.get(model);
  const root = as?.root;
  if (!as || !root) {
    return text;
  }
  const { prefix, xsi, blocks } = as;
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const indent = '  ';
  const write = (id: string): string[] => {
    const entity = model.entities.get(id);
    return entity ? [elementOf(model, entity, prefix, xsi, indent, eol)] : [];
  };
  const splices: Splice[] = [];
  const touched = new Set([...model.changed, ...model.removed]);
  for (const block of blocks) {
    if (block.ids.some(id => touched.has(id))) {
      splices.push({ start: block.start, end: block.end, text: block.ids.flatMap(write).join(`${eol}${indent}`) });
    }
  }
  const added = [...model.added].flatMap(write).join(`${eol}${indent}`);
  if (added) {
    const last = blocks.at(-1);
    if (last) {
      splices.push({ start: last.end, end: last.end, text: `${eol}${eol}${indent}${added}` });
    } else if (root.close) {
      splices.push({ start: root.close.start, end: root.close.start, text: `${indent}${added}${eol}` });
    } else {
      const tag = `${text.slice(root.tag.start, root.tag.end).slice(0, -2).trimEnd()}>`;
      splices.push({ ...root.tag, text: `${tag}${eol}${indent}${added}${eol}</${root.name}>` });
    }
  }
  if (splices.length && !root.attributes.some(one => one.value === SPACE_XSI)) {
    const at = root.tag.start + 1 + root.name.length;
    splices.push({ start: at, end: at, text: ` xmlns:xsi="${SPACE_XSI}"` });
  }
  return applied(text, splices);
}

/** A whole ifcXML file of a model, as when an .ifc file is saved as one. */
export function xmlOf(model: Model, name: string, at = '2026-01-01T00:00:00'): string {
  const ids = (value: Value): Value =>
    isList(value)
      ? value.map(ids)
      : isRef(value)
        ? { ref: `i${value.ref}` }
        : isTyped(value)
          ? { type: value.type, value: ids(value.value) }
          : value;
  const whole = new Model('xml', model.schema.name, '');
  const step = model.form === 'step';
  for (const one of model.entities.values()) {
    whole.take(
      step
        ? {
            id: `i${one.id}`,
            type: one.type,
            values: new Map([...one.values].map(([key, value]) => [key, ids(value)])),
          }
        : one,
    );
  }
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<ifcXML xmlns="${SPACE_IFC4}" xmlns:xsi="${SPACE_XSI}" id="ifcXML4">`,
    '  <header>',
    `    <name>${escaped(name)}</name>`,
    `    <time_stamp>${at}</time_stamp>`,
    '    <author></author>',
    '    <organization></organization>',
    '    <preprocessor_version>Plicea</preprocessor_version>',
    '    <originating_system>Plicea</originating_system>',
    '    <authorization></authorization>',
    '    <documentation></documentation>',
    '  </header>',
    ...[...whole.entities.values()].map(one => `  ${elementOf(whole, one, '', 'xsi', '  ', '\n')}`),
    '</ifcXML>',
    '',
  ].join('\n');
}
