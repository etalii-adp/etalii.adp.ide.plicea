/* Writing a model as ifcXML: what was not changed is written back as it was. */
import { applied, escaped, type Splice } from '../../../../libraries/library-xml/0.0.1/public';
import { Model, type Entity } from './model';
import { isBytes, isDerived, isList, isRef, isTyped, isWord, tidy, type Value } from './schema/values';
import { SPACE_IFC4, SPACE_XSI, WRAPPER, writtenFormOf } from './xml';

export const simpleSaid = (value: Value): string =>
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
export const isSimple = (value: Value): boolean =>
  isList(value)
    ? value.length > 0 && value.every(one => typeof one === 'number' || (isList(one) && isSimple(one)))
    : typeof value !== 'object' || isWord(value) || isBytes(value);
/* an attribute keeps a line end only as a code */
export const inAttribute = (said: string): string =>
  escaped(said).replace(/\r/g, '&#13;').replace(/\n/g, '&#10;').replace(/\t/g, '&#9;');
/* an entity as an element that names the others by their ids */
export function elementOf(
  model: Model,
  entity: Entity,
  prefix: string,
  xsi: string,
  indent: string,
  eol: string,
): string {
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
  const as = writtenFormOf(model);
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
