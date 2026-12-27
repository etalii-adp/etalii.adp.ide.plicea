/* The STEP form of IFC (.ifc), as ISO 10303-21 defines it: a head that says the schema, and a statement for each entity,
   #55=IFCWALL('...',$,...);. It is read in one pass, and written back by replacing the statements that changed: what
   did not change in one keeps the way it was written, and new statements come after the last. */
import { Model, type Entity } from './model';
import { kindOfValue, schemaSaid, valueTypeNamed, type Attribute, type Schema } from './schema';
import { isBytes, isDerived, isList, isRef, isTyped, isWord, refsIn, same, tidy, type Value } from './values';

/** Whether a text is a STEP file, by how it starts. */
export const isStep = (text: string): boolean => /^\uFEFF?\s*(?:\/\*[^*]*\*\/\s*)?ISO-10303-21\s*;/.test(text);

/* ---- texts ---- */

/** A text as a STEP file has it between its quotes, read. */
export function textRead(raw: string): string {
  if (!raw.includes('\\') && !raw.includes("''")) {
    return raw;
  }
  return raw
    .replace(/''/g, "'")
    .replace(/\\X2\\([0-9A-Fa-f]*)\\X0\\/g, (_all, hex: string) =>
      (hex.match(/.{4}/g) ?? []).map(one => String.fromCharCode(Number.parseInt(one, 16))).join(''),
    )
    .replace(/\\X4\\([0-9A-Fa-f]*)\\X0\\/g, (_all, hex: string) =>
      (hex.match(/.{8}/g) ?? []).map(one => String.fromCodePoint(Number.parseInt(one, 16))).join(''),
    )
    .replace(/\\X\\([0-9A-Fa-f]{2})/g, (_all, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)))
    .replace(/\\S\\([\s\S])/g, (_all, one: string) => String.fromCharCode(one.charCodeAt(0) + 128))
    .replace(/\\P[A-I]\\/g, '')
    .replace(/\\\\/g, '\\');
}
/** A text as a STEP file writes it, its quotes included: what is outside the basic characters goes in as codes. */
export const textWritten = (said: string): string =>
  `'${said
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "''")
    .replace(
      /[^ -~]+/g,
      run =>
        `\\X2\\${Array.from({ length: run.length }, (_one, at) =>
          run.charCodeAt(at).toString(16).toUpperCase().padStart(4, '0'),
        ).join('')}\\X0\\`,
    )}'`;
/** A real as a STEP file writes it, always with its point: 3. and 1.5E-07 */
export function realWritten(value: number): string {
  const [mantissa = '0', exponent] = String(tidy(value)).split('e');
  const pointed = mantissa.includes('.') ? mantissa : `${mantissa}.`;
  return exponent === undefined ? pointed : `${pointed}E${exponent.replace('+', '')}`;
}
/** A value as a STEP file writes it, of the kind its attribute has. */
export function written(value: Value, kind: string): string {
  if (value === null) {
    return '$';
  }
  if (typeof value === 'string') {
    return textWritten(value);
  }
  if (typeof value === 'number') {
    return kind === 'i' || (kind === '' && Number.isInteger(value)) ? String(Math.round(value)) : realWritten(value);
  }
  if (typeof value === 'boolean') {
    return value ? '.T.' : '.F.';
  }
  if (isList(value)) {
    return `(${value.map(one => written(one, kind)).join(',')})`;
  }
  if (isRef(value)) {
    return `#${value.ref}`;
  }
  if (isWord(value)) {
    return `.${value.word}.`;
  }
  if (isTyped(value)) {
    return `${value.type.toUpperCase()}(${written(value.value, kindOfValue(value.type))})`;
  }
  return isBytes(value) ? `"${value.bytes}"` : '*';
}

/* ---- reading ---- */

interface Argument {
  readonly value: Value;
  readonly start: number;
  readonly end: number;
}
class StepFault extends Error {
  constructor(
    message: string,
    readonly at: number,
  ) {
    super(message);
  }
}
const NUMBER = /[+-]?\d+(?:\.\d*)?(?:[Ee][+-]?\d+)?/y;
const NAME = /[A-Za-z_]\w*/y;
const SPACE = /(?:\s|\/\*(?:[^*]|\*(?!\/))*\*\/)*/y;
/* reads the values of a statement, from a place in the text */
class Reader {
  at = 0;
  constructor(readonly text: string) {}
  space(): void {
    const code = this.text.charCodeAt(this.at);
    if (code > 32 && code !== 47) {
      return;
    }
    SPACE.lastIndex = this.at;
    SPACE.exec(this.text);
    this.at = SPACE.lastIndex;
  }
  want(sign: string): void {
    this.space();
    if (this.text[this.at] !== sign) {
      throw new StepFault(`"${sign}" was expected`, this.at);
    }
    this.at++;
  }
  match(pattern: RegExp, what: string): string {
    pattern.lastIndex = this.at;
    const found = pattern.exec(this.text);
    if (!found) {
      throw new StepFault(`${what} was expected`, this.at);
    }
    this.at = pattern.lastIndex;
    return found[0];
  }
  private quoted(sign: string): string {
    const start = ++this.at;
    for (;;) {
      const end = this.text.indexOf(sign, this.at);
      if (end < 0) {
        throw new StepFault('A text is not closed', start - 1);
      }
      this.at = end + 1;
      if (this.text[this.at] !== sign) {
        return this.text.slice(start, end);
      }
      this.at++;
    }
  }
  value(): Value {
    this.space();
    const sign = this.text[this.at];
    switch (sign) {
      case '$':
        this.at++;
        return null;
      case '*':
        this.at++;
        return { derived: true };
      case "'":
        return textRead(this.quoted("'"));
      case '"':
        return { bytes: this.quoted('"') };
      case '(':
        return this.list().map(one => one.value);
      case '#':
        this.at++;
        return { ref: this.match(/\d+/y, 'The number of an entity') };
      case '.': {
        this.at++;
        const said = this.match(NAME, 'A word');
        this.want('.');
        return said === 'T' ? true : said === 'F' ? false : { word: said };
      }
      default:
        break;
    }
    if (sign !== undefined && /[-+\d]/.test(sign)) {
      return Number(this.match(NUMBER, 'A number'));
    }
    const type = this.match(NAME, 'A value');
    this.space();
    const inside = this.list();
    return { type: valueTypeNamed(type), value: inside[0]?.value ?? null };
  }
  list(): Argument[] {
    const found: Argument[] = [];
    this.want('(');
    this.space();
    if (this.text[this.at] === ')') {
      this.at++;
      return found;
    }
    for (;;) {
      this.space();
      const start = this.at;
      const value = this.value();
      found.push({ value, start, end: this.at });
      this.space();
      if (this.text[this.at] === ')') {
        this.at++;
        return found;
      }
      this.want(',');
    }
  }
}

/** Finds the line of an offset; asked in rising order, it reads the text once. */
export function lineCounter(text: string): (offset: number) => number {
  let line = 1;
  let from = 0;
  return offset => {
    if (offset < from) {
      line = 1;
      from = 0;
    }
    for (let at = text.indexOf('\n', from); at >= 0 && at < offset; at = text.indexOf('\n', at + 1)) {
      line++;
      from = at + 1;
    }
    return line;
  };
}
/* where the statement that starts at a place ends: past its semicolon, or past the line where it has none */
function past(text: string, from: number): number {
  let at = from;
  while (at < text.length) {
    const sign = text[at];
    if (sign === ';') {
      return at + 1;
    }
    if (sign === "'") {
      const end = text.indexOf("'", at + 1);
      at = end < 0 ? text.length : end;
    }
    at++;
  }
  return text.length;
}

const nameAt = (attributes: readonly Attribute[] | undefined, at: number): string => attributes?.[at]?.name ?? `$${at}`;
const spansOf = new WeakMap<Model, Map<string, { start: number; end: number }>>();
const ends = new WeakMap<Model, number>();
const MOST_FAULTS = 200;

/** Reads a STEP file. It never throws: what cannot be read is a fault of the model, on its line. */
export function readStep(text: string): Model {
  const said = /FILE_SCHEMA\s*\(\s*\(\s*'([^']*)'/i.exec(text.slice(0, 20_000));
  const schema = schemaSaid(said?.[1] ?? '');
  const model = new Model('step', schema ?? 'IFC4', text);
  const spans = new Map<string, { start: number; end: number }>();
  spansOf.set(model, spans);
  const lines = lineCounter(text);
  const fault = (severity: 'error' | 'warning', message: string, at: number, id?: string): void => {
    if (model.faults.length < MOST_FAULTS) {
      model.faults.push({ severity, message, line: lines(at), ...(id === undefined ? {} : { id }) });
    }
  };
  if (!isStep(text)) {
    fault('error', 'This is no IFC file: it does not start with ISO-10303-21;', 0);
    return model;
  }
  if (!schema) {
    fault(
      'error',
      said?.[1]
        ? `The schema ${said[1]} is not known here: IFC2X3, IFC4 and IFC4X3 are`
        : "The head does not say the schema, as FILE_SCHEMA(('IFC4'));",
      said?.index ?? 0,
    );
  }
  const data = /(?:^|[\s;])DATA\s*(?:\([^)]*\)\s*)?;/i.exec(text);
  if (!data) {
    fault('error', 'The file has no DATA section', 0);
    return model;
  }
  const reader = new Reader(text);
  reader.at = data.index + data[0].length;
  ends.set(model, reader.at);
  for (;;) {
    reader.space();
    const start = reader.at;
    if (text[start] !== '#') {
      if (start >= text.length) {
        fault('error', 'The DATA section does not end with ENDSEC;', text.length);
        break;
      }
      if (/^ENDSEC\s*;/i.test(text.slice(start, start + 20))) {
        break;
      }
      fault('error', 'A statement starts with # and a number', start);
      reader.at = past(text, start);
      continue;
    }
    try {
      reader.at++;
      const id = reader.match(/\d+/y, 'The number of an entity');
      reader.want('=');
      reader.space();
      if (text[reader.at] === '(') {
        /* an entity of several at once, which IFC does not use: kept in the file, and not read */
        reader.at = past(text, reader.at);
        continue;
      }
      const type = model.schema.named(reader.match(NAME, 'The name of an entity'));
      const given = reader.list();
      reader.want(';');
      if (model.entities.has(id)) {
        fault('error', `#${id} is there twice`, start, id);
        continue;
      }
      const attributes = model.schema.attributes(type);
      if (!attributes) {
        fault('warning', `${type} is no entity of ${model.schema.name}`, start, id);
      } else if (attributes.length !== given.length) {
        fault(
          'error',
          `${type} has ${attributes.length} attributes in ${model.schema.name}, and #${id} gives ${given.length}`,
          start,
          id,
        );
      }
      model.take({
        id,
        type,
        values: new Map(given.map((one, at) => [nameAt(attributes, at), one.value])),
      });
      spans.set(id, { start, end: reader.at });
      ends.set(model, reader.at);
    } catch (error) {
      if (!(error instanceof StepFault)) {
        throw error;
      }
      /* said on the line the statement starts on: a text that does not end is found out far below it */
      fault('error', error.message, start);
      reader.at = past(text, Math.max(error.at, start + 1));
      ends.set(model, reader.at);
    }
  }
  for (const entity of model.entities.values()) {
    for (const value of entity.values.values()) {
      refsIn(value, id => {
        if (!model.entities.has(id)) {
          fault('error', `#${entity.id} names #${id}, which is not there`, spans.get(entity.id)?.start ?? 0, entity.id);
        }
      });
    }
  }
  return model;
}

/** Where an entity is written in the text the model was read from. */
export const stepSpan = (model: Model, id: string): { start: number; end: number } | undefined =>
  spansOf.get(model)?.get(id);

/* ---- writing ---- */

const kindAt = (schema: Schema, entity: Entity, name: string): string =>
  schema.attribute(entity.type, name)?.kind ?? '';
/** The statement of an entity. */
export const statement = (schema: Schema, entity: Entity): string =>
  `#${entity.id}=${entity.type.toUpperCase()}(${[...entity.values]
    .map(([name, value]) => written(value, kindAt(schema, entity, name)))
    .join(',')});`;
/* a statement again, in which each value that says the same is as it was written */
function rewritten(model: Model, entity: Entity, was: string): string {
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
  const spans = spansOf.get(model) ?? new Map<string, { start: number; end: number }>();
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const parts: string[] = [];
  let at = 0;
  const touched = [...model.changed, ...model.removed]
    .flatMap(id => {
      const span = spans.get(id);
      return span ? [{ id, span }] : [];
    })
    .sort((a, b) => a.span.start - b.span.start);
  const end = ends.get(model) ?? text.length;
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
