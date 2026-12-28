/* Writing a model as STEP: what was not changed is written back as it was. */
import type { Entity, Model } from './model';
import type { Schema } from './schema/schema';
import { Reader, endIn, spansIn, textWritten, written } from './step';
import { isDerived, isList, isRef, isTyped, same, type Value } from './schema/values';

export const kindAt = (schema: Schema, entity: Entity, name: string): string =>
  schema.attribute(entity.type, name)?.kind ?? '';
/** The statement of an entity. */
export const statement = (schema: Schema, entity: Entity): string =>
  `#${entity.id}=${entity.type.toUpperCase()}(${[...entity.values]
    .map(([name, value]) => written(value, kindAt(schema, entity, name)))
    .join(',')});`;
/* a statement again, in which each value that says the same is as it was written */
export function rewritten(model: Model, entity: Entity, was: string): string {
  const reader = new Reader(was);
  reader.at = was.indexOf('(');
  const given = reader.list();
  const values = [...entity.values];
  if (given.length !== values.length) {
    return statement(model.schema, entity);
  }
  let now = was;
  for (let at = given.length - 1; at >= 0; at--) {
    const [one, held] = [given[at], values[at]];
    if (one && held && !same(one.value, held[1])) {
      now = now.slice(0, one.start) + written(held[1], kindAt(model.schema, entity, held[0])) + now.slice(one.end);
    }
  }
  return now;
}
/** The text of a STEP file with what changed in its model. New statements stand together after the last, a blank line
    before them, so that what two people add at once are two stretches of the file. */
export function writeStep(model: Model): string {
  const text = model.text;
  const spans = spansIn(model) ?? new Map<string, { start: number; end: number }>();
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const parts: string[] = [];
  let at = 0;
  const touched = [...model.changed, ...model.removed]
    .flatMap(id => {
      const span = spans.get(id);
      return span ? [{ id, span }] : [];
    })
    .sort((a, b) => a.span.start - b.span.start);
  const end = endIn(model) ?? text.length;
  for (const { id, span } of touched) {
    const entity = model.entities.get(id);
    parts.push(text.slice(at, span.start));
    at = span.end;
    if (entity) {
      parts.push(rewritten(model, entity, text.slice(span.start, span.end)));
    } else {
      /* the line it stood on goes with it */
      const rest = /^[ \t]*\r?\n/.exec(text.slice(at, at + 40));
      if (rest && at < end) {
        at += rest[0].length;
      }
    }
  }
  if (at < end) {
    parts.push(text.slice(at, end));
    at = end;
  }
  const added = [...model.added].flatMap(id => model.entities.get(id) ?? []);
  if (added.length) {
    parts.push(eol, eol, added.map(one => statement(model.schema, one)).join(eol));
  }
  parts.push(text.slice(at));
  return parts.join('');
}
/** Whether a value is there and says something. */
export const says = (value: Value): boolean => value !== null && !isDerived(value);
/** A whole STEP file of a model, as when an ifcXML file is saved as one. ids are numbers there. */
export function stepOf(model: Model, name: string, at?: string): string {
  const numbers = new Map([...model.entities.keys()].map((id, at) => [id, String(at + 1)]));
  const moved = (value: Value): Value =>
    isList(value)
      ? value.map(moved)
      : isRef(value)
        ? numbers.has(value.ref)
          ? { ref: numbers.get(value.ref) ?? '' }
          : null
        : isTyped(value)
          ? { type: value.type, value: moved(value.value) }
          : value;
  const statements = [...model.entities.values()].map(one =>
    statement(model.schema, {
      id: numbers.get(one.id) ?? '',
      type: one.type,
      values: new Map([...one.values].map(([key, value]) => [key, moved(value)])),
    }),
  );
  return [...stepHead(name, model.schema.name, at), ...statements, 'ENDSEC;', 'END-ISO-10303-21;', ''].join('\n');
}
/** The first lines of a STEP file, up to its data. */
export const stepHead = (name: string, schema = 'IFC4', at = '2026-01-01T00:00:00'): string[] => [
  'ISO-10303-21;',
  'HEADER;',
  "FILE_DESCRIPTION(('ViewDefinition [DesignTransferView_V1.0]'),'2;1');",
  `FILE_NAME(${textWritten(name)},'${at}',(''),(''),'Plicea','Plicea','');`,
  `FILE_SCHEMA(('${schema}'));`,
  'ENDSEC;',
  'DATA;',
];
