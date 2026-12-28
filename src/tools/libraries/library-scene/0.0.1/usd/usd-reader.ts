/* Reads the text of a USD layer word by word into its prims and their properties. */
import {
  type Body,
  Failed,
  LIST_OPS,
  type ListOp,
  SPECIFIERS,
  type Span,
  type Specifier,
  type UsdMeta,
  type UsdPrim,
  type UsdProperty,
  type UsdValue,
  type UsdVariant,
  type UsdVariantSet,
  isDictionary,
  isPath,
  isPrimName,
  sentence,
} from './read';
import { ValueReader } from './usd-reader/usd-values';

/* Goes through the text of a USD layer. */
export class Reader extends ValueReader {
  /* what is between the braces of a prim or a variant, or the prims of the layer where top is set */
  body(parent: string, inVariant: boolean, top: boolean): Body {
    const properties: UsdProperty[] = [];
    const children: UsdPrim[] = [];
    const variantSets: UsdVariantSet[] = [];
    for (;;) {
      this.skip();
      if (this.done || this.peek() === '}') {
        if (this.peek() === '}' && top) {
          this.found('error', 'A "}" closes nothing here', this.at);
          this.at++;
          continue;
        }
        return { properties, children, variantSets };
      }
      const from = this.at;
      try {
        const word = this.peekWord();
        if (SPECIFIERS.has(word)) {
          children.push(this.prim(parent, inVariant));
        } else if (top) {
          throw new Failed('def, over or class is expected here', this.at);
        } else if (word === 'variantSet') {
          variantSets.push(this.variantSet(parent));
        } else {
          const property = this.property();
          if (property) {
            properties.push(property);
          }
        }
      } catch (error) {
        if (!(error instanceof Failed)) {
          throw error;
        }
        this.found('error', sentence(error.message), error.at, parent || undefined);
        /* on at the next line, or after the line the mistake is in */
        const next = this.text.indexOf('\n', Math.max(error.at, from));
        this.at = next < 0 ? this.text.length : next + 1;
      }
    }
  }
  private prim(parent: string, inVariant: boolean): UsdPrim {
    const start = this.at;
    const specifier = this.word() as Specifier;
    this.skip(false);
    let type = '';
    if (this.peek() !== '"' && this.peek() !== "'") {
      type = this.word();
      if (!type) {
        throw new Failed(`the type or the name of a prim is expected after ${specifier}`, this.at);
      }
      this.skip(false);
    }
    const nameStart = this.at;
    const name = this.string();
    const nameSpan = { start: nameStart, end: this.at };
    const path = `${parent}/${name}`;
    if (!isPrimName(name)) {
      this.found(
        'error',
        `"${name}" is no name of a prim: letters, digits and _, not starting with a digit`,
        nameStart,
        path,
      );
    }
    this.skip();
    let metadata: UsdMeta[] = [];
    let metaSpan: Span | undefined;
    if (this.peek() === '(') {
      ({ entries: metadata, span: metaSpan } = this.metadata());
      this.skip();
    }
    if (!this.take('{')) {
      throw new Failed(`"{" is missing after the prim "${name}"`, this.at);
    }
    const bodyStart = this.at;
    const { properties, children, variantSets } = this.body(path, inVariant, false);
    const bodyEnd = this.at;
    if (!this.take('}')) {
      this.found('error', `The prim "${name}" is not closed with "}"`, start, path);
    }
    return {
      specifier,
      type,
      name,
      path,
      metadata,
      properties,
      children,
      variantSets,
      span: { start, end: this.at },
      nameSpan,
      ...(metaSpan ? { metaSpan } : {}),
      body: { start: bodyStart, end: bodyEnd },
      line: this.lineOf(start).line,
      inVariant,
    };
  }
  private variantSet(parent: string): UsdVariantSet {
    const start = this.at;
    this.word();
    this.skip(false);
    const name = this.string();
    this.expect('=', `after the variant set "${name}"`);
    this.expect('{', `after the variant set "${name}"`);
    const variants: UsdVariant[] = [];
    for (;;) {
      this.skip();
      if (this.take('}')) {
        return { name, variants, span: { start, end: this.at } };
      }
      const variant = this.string();
      this.skip();
      if (this.peek() === '(') {
        this.metadata();
      }
      this.expect('{', `after the variant "${variant}"`);
      const { properties, children } = this.body(parent, true, false);
      this.expect('}', `at the end of the variant "${variant}"`);
      variants.push({ name: variant, properties, children });
    }
  }
  private property(): UsdProperty | undefined {
    const start = this.at;
    let word = this.word();
    let listOp: ListOp | undefined;
    let custom = false;
    let uniform = false;
    const next = (): void => {
      this.skip(false);
      word = this.word();
    };
    if (LIST_OPS.has(word)) {
      listOp = word as ListOp;
      next();
    }
    if (listOp === 'reorder' && (word === 'nameChildren' || word === 'properties')) {
      /* the order of the children or the properties: read and passed over */
      this.skip(false);
      if (this.take('=')) {
        this.value();
      }
      return undefined;
    }
    if (word === 'custom') {
      custom = true;
      next();
    }
    if (word === 'uniform' || word === 'varying') {
      uniform = word === 'uniform';
      next();
    }
    const type = word;
    if (!type) {
      throw new Failed('a property is expected here: its type and its name', this.at);
    }
    let array = false;
    if (this.take('[')) {
      if (!this.take(']')) {
        throw new Failed(`"]" is missing after ${type}[`, this.at);
      }
      array = true;
    }
    this.skip(false);
    const full = this.word();
    if (!full) {
      throw new Failed(`the name of a property is expected after ${type}`, this.at);
    }
    const written = full.endsWith('.connect') ? 'connect' : full.endsWith('.timeSamples') ? 'timeSamples' : 'value';
    const name = written === 'value' ? full : full.slice(0, full.lastIndexOf('.'));
    this.skip(false);
    let value: UsdValue | undefined;
    let valueSpan: Span | undefined;
    if (this.take('=')) {
      this.skip(false);
      const valueStart = this.at;
      value = this.value();
      valueSpan = { start: valueStart, end: this.at };
      this.skip(false);
    }
    let metadata: UsdMeta[] = [];
    if (this.peek() === '(') {
      metadata = this.metadata().entries;
    }
    const end = this.at;
    this.skip(false);
    if (!this.done && !'\n;}'.includes(this.peek())) {
      throw new Failed(`the property ${name} ends here, and something follows on its line`, this.at);
    }
    const targets =
      type === 'rel' || written === 'connect'
        ? (isPath(value) ? [value] : Array.isArray(value) ? (value as readonly UsdValue[]).filter(isPath) : []).map(
            one => one.path,
          )
        : undefined;
    const samples =
      written === 'timeSamples' && isDictionary(value)
        ? Object.entries(value.dictionary)
            .map(([time, at]) => ({ time: Number(time), value: at }))
            .filter(one => Number.isFinite(one.time))
            .sort((one, other) => one.time - other.time)
        : undefined;
    return {
      name,
      type,
      array,
      custom,
      uniform,
      ...(listOp ? { listOp } : {}),
      ...(value !== undefined && !targets && !samples ? { value } : {}),
      ...(targets ? { targets } : {}),
      ...(samples ? { samples } : {}),
      metadata,
      span: { start, end },
      ...(valueSpan ? { valueSpan } : {}),
      written,
      line: this.lineOf(start).line,
    };
  }
}
