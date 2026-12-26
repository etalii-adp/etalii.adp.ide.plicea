/* A USD layer in its text form (.usda), read as what it says and where it says it: the metadata of the layer, its prims
   with their metadata, properties, variant sets and children, and of each the places in the text a change is spliced
   at (edit.ts). It is read leniently: what cannot be read is a finding with its line, and the reading goes on at the
   next line, so that a layer with a mistake still shows what the rest of it holds. Nothing here composes layers
   (stage.ts does) or knows a page. */

export interface Span {
  readonly start: number;
  readonly end: number;
}
export interface UsdFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly line: number;
  readonly column: number;
  /* the prim it is about, by its path, where it is about one */
  readonly prim?: string;
}

/* a file another file names, with the prim of it where one is named: @./pump.glb@ or @props.usda@</Props/Valve> */
export interface UsdAsset {
  readonly asset: string;
  readonly prim?: string;
}
export interface UsdPath {
  readonly path: string;
}
export interface UsdTuple {
  readonly tuple: readonly UsdValue[];
}
/* a list of numbers, or of tuples of numbers all as wide, kept flat: the points of a mesh are many */
export interface UsdNumbers {
  readonly numbers: readonly number[];
  readonly width: number;
}
export interface UsdDictionary {
  readonly dictionary: Readonly<Record<string, UsdValue>>;
}
export type UsdValue =
  number | string | boolean | null | UsdAsset | UsdPath | UsdTuple | UsdNumbers | UsdDictionary | readonly UsdValue[];

export type ListOp = 'add' | 'prepend' | 'append' | 'delete' | 'reorder';
export interface UsdMeta {
  readonly name: string;
  readonly listOp?: ListOp;
  readonly value: UsdValue;
  /* the whole entry, and its value alone */
  readonly span: Span;
  readonly valueSpan: Span;
  readonly line: number;
}
export interface UsdSample {
  readonly time: number;
  readonly value: UsdValue;
}
export interface UsdProperty {
  /* its name without .connect or .timeSamples */
  readonly name: string;
  /* float3, token, rel, …, without the [] of a list */
  readonly type: string;
  readonly array: boolean;
  readonly custom: boolean;
  readonly uniform: boolean;
  readonly listOp?: ListOp;
  /* what it holds, where it says a value */
  readonly value?: UsdValue;
  /* what it is connected to (.connect) or, of a relationship, what it leads to */
  readonly targets?: readonly string[];
  /* its values over time (.timeSamples), in the order of their times */
  readonly samples?: readonly UsdSample[];
  readonly metadata: readonly UsdMeta[];
  /* the whole statement, and its value alone where it has one */
  readonly span: Span;
  readonly valueSpan?: Span;
  /* which of the three it was written as */
  readonly written: 'value' | 'connect' | 'timeSamples';
  readonly line: number;
}
export interface UsdVariantSet {
  readonly name: string;
  readonly variants: readonly UsdVariant[];
  readonly span: Span;
}
export interface UsdVariant {
  readonly name: string;
  readonly properties: readonly UsdProperty[];
  readonly children: readonly UsdPrim[];
}
export type Specifier = 'def' | 'over' | 'class';
export interface UsdPrim {
  readonly specifier: Specifier;
  /* Xform, Mesh, …; '' where it says none */
  readonly type: string;
  readonly name: string;
  /* /World/Pump; a prim of a variant is at the path it has once the variant is chosen */
  readonly path: string;
  readonly metadata: readonly UsdMeta[];
  readonly properties: readonly UsdProperty[];
  readonly children: readonly UsdPrim[];
  readonly variantSets: readonly UsdVariantSet[];
  /* the whole prim from its specifier to its closing brace, its name with its quotes, its metadata with its
     parentheses, and what is between its braces */
  readonly span: Span;
  readonly nameSpan: Span;
  readonly metaSpan?: Span;
  readonly body: Span;
  readonly line: number;
  /* whether it is written inside a variant, where a change of the text is not offered */
  readonly inVariant: boolean;
}
export interface UsdLayer {
  readonly text: string;
  /* the version its first line says, '' where it has no such line */
  readonly version: string;
  readonly metadata: readonly UsdMeta[];
  readonly metaSpan?: Span;
  readonly prims: readonly UsdPrim[];
  readonly byPath: ReadonlyMap<string, UsdPrim>;
  readonly findings: readonly UsdFinding[];
}

export const isAsset = (value: unknown): value is UsdAsset =>
  typeof value === 'object' && value !== null && 'asset' in value;
export const isPath = (value: unknown): value is UsdPath =>
  typeof value === 'object' && value !== null && 'path' in value;
export const isTuple = (value: unknown): value is UsdTuple =>
  typeof value === 'object' && value !== null && 'tuple' in value;
export const isNumbers = (value: unknown): value is UsdNumbers =>
  typeof value === 'object' && value !== null && 'numbers' in value;
export const isDictionary = (value: unknown): value is UsdDictionary =>
  typeof value === 'object' && value !== null && 'dictionary' in value;

/** The numbers of a value that is a number, a tuple of numbers or a list of either; nothing for any other. */
export function numbersOf(value: UsdValue | undefined): readonly number[] | undefined {
  if (typeof value === 'number') {
    return [value];
  }
  if (isNumbers(value)) {
    return value.numbers;
  }
  if (isTuple(value)) {
    return value.tuple.every(one => typeof one === 'number') ? (value.tuple as readonly number[]) : undefined;
  }
  if (Array.isArray(value) && value.length === 0) {
    return [];
  }
  return undefined;
}
/** The texts of a value that is a text or a list of texts. */
export function textsOf(value: UsdValue | undefined): readonly string[] {
  if (typeof value === 'string') {
    return [value];
  }
  return Array.isArray(value) ? (value as readonly UsdValue[]).filter(one => typeof one === 'string') : [];
}
/** The files a value names: one, or a list of them. */
export function assetsOf(value: UsdValue | undefined): readonly UsdAsset[] {
  if (isAsset(value)) {
    return [value];
  }
  return Array.isArray(value) ? (value as readonly UsdValue[]).filter(isAsset) : [];
}
export const propertyOf = (prim: UsdPrim, name: string): UsdProperty | undefined =>
  prim.properties.find(one => one.name === name && one.written === 'value') ??
  prim.properties.find(one => one.name === name);
export const metaOf = (metadata: readonly UsdMeta[], name: string): UsdMeta | undefined =>
  metadata.find(one => one.name === name);

/* ---- the reading ---- */

const SPECIFIERS = new Set(['def', 'over', 'class']);
const LIST_OPS = new Set(['add', 'prepend', 'append', 'delete', 'reorder']);
const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
/** Whether a text can be the name of a prim. */
export const isPrimName = (name: string): boolean => NAME.test(name);

class Failed extends Error {
  constructor(
    message: string,
    readonly at: number,
  ) {
    super(message);
  }
}

class Reader {
  at = 0;
  readonly findings: UsdFinding[] = [];
  private readonly lineStarts: number[] = [0];

  constructor(readonly text: string) {
    for (let index = text.indexOf('\n'); index >= 0; index = text.indexOf('\n', index + 1)) {
      this.lineStarts.push(index + 1);
    }
  }

  lineOf(offset: number): { line: number; column: number } {
    let low = 0;
    let high = this.lineStarts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if ((this.lineStarts[middle] ?? 0) <= offset) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }
    return { line: low + 1, column: offset - (this.lineStarts[low] ?? 0) + 1 };
  }
  found(severity: 'error' | 'warning', message: string, offset: number, prim?: string): void {
    if (this.findings.length < 200) {
      this.findings.push({ severity, message, ...this.lineOf(offset), ...(prim ? { prim } : {}) });
    }
  }

  /* past blanks and comments; with lines, past the ends of lines and ; too */
  skip(lines = true): void {
    const { text } = this;
    for (;;) {
      const char = text[this.at];
      if (char === ' ' || char === '\t' || char === '\r' || (lines && (char === '\n' || char === ';'))) {
        this.at++;
      } else if (char === '#') {
        const end = text.indexOf('\n', this.at);
        this.at = end < 0 ? text.length : end;
      } else {
        return;
      }
    }
  }
  get done(): boolean {
    return this.at >= this.text.length;
  }
  peek(): string {
    return this.text[this.at] ?? '';
  }
  take(char: string): boolean {
    if (this.text[this.at] === char) {
      this.at++;
      return true;
    }
    return false;
  }
  expect(char: string, where: string): void {
    this.skip();
    if (!this.take(char)) {
      throw new Failed(`"${char}" is missing ${where}`, this.at);
    }
  }
  /* a word: letters, digits, _ and, inside it, : and . as the names of properties and their types have them */
  word(): string {
    const { text } = this;
    const from = this.at;
    let at = from;
    if (/[A-Za-z_]/.test(text[at] ?? '')) {
      at++;
      while (at < text.length && /[A-Za-z0-9_:.]/.test(text[at] ?? '')) {
        at++;
      }
      while (at > from && (text[at - 1] === ':' || text[at - 1] === '.')) {
        at--;
      }
    }
    this.at = at;
    return text.slice(from, at);
  }
  peekWord(): string {
    const from = this.at;
    const word = this.word();
    this.at = from;
    return word;
  }
  string(): string {
    const { text } = this;
    const quote = text[this.at];
    if (quote !== '"' && quote !== "'") {
      throw new Failed('a text in quotes is expected', this.at);
    }
    const triple = text.startsWith(quote.repeat(3), this.at);
    const close = triple ? quote.repeat(3) : quote;
    let at = this.at + close.length;
    let said = '';
    for (;;) {
      if (at >= text.length || (!triple && text[at] === '\n')) {
        throw new Failed('a text is not closed', this.at);
      }
      if (text.startsWith(close, at)) {
        this.at = at + close.length;
        return said;
      }
      if (text[at] === '\\' && at + 1 < text.length) {
        const next = text[at + 1] ?? '';
        said += next === 'n' ? '\n' : next === 't' ? '\t' : next === 'r' ? '\r' : next;
        at += 2;
      } else {
        said += text[at];
        at++;
      }
    }
  }
  asset(): UsdAsset {
    const { text } = this;
    const close = text.startsWith('@@@', this.at) ? '@@@' : '@';
    const end = text.indexOf(close, this.at + close.length);
    if (end < 0 || (close === '@' && text.slice(this.at, end).includes('\n'))) {
      throw new Failed('the name of a file is not closed with @', this.at);
    }
    const asset = text.slice(this.at + close.length, end);
    this.at = end + close.length;
    if (text[this.at] === '<') {
      return { asset, prim: this.path().path };
    }
    return { asset };
  }
  path(): UsdPath {
    const end = this.text.indexOf('>', this.at);
    if (end < 0 || this.text.slice(this.at, end).includes('\n')) {
      throw new Failed('a path is not closed with >', this.at);
    }
    const path = this.text.slice(this.at + 1, end).trim();
    this.at = end + 1;
    return { path };
  }
  number(): number | undefined {
    const match = /^[+-]?(?:inf|nan|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(this.text.slice(this.at, this.at + 40));
    if (!match) {
      return undefined;
    }
    const said = match[0];
    /* a word that starts as inf or nan does, as info, is no number */
    if (/[a-z]$/.test(said) && /[A-Za-z0-9_:]/.test(this.text[this.at + said.length] ?? '')) {
      return undefined;
    }
    this.at += said.length;
    if (said.endsWith('inf')) {
      return said.startsWith('-') ? -Infinity : Infinity;
    }
    return said.endsWith('nan') ? Number.NaN : Number(said);
  }

  value(): UsdValue {
    this.skip(false);
    const char = this.peek();
    if (char === '"' || char === "'") {
      return this.string();
    }
    if (char === '@') {
      const asset = this.asset();
      this.afterItem();
      return asset;
    }
    if (char === '<') {
      const path = this.path();
      this.afterItem();
      return path;
    }
    if (char === '(') {
      return this.tuple();
    }
    if (char === '[') {
      return this.list();
    }
    if (char === '{') {
      return this.dictionary();
    }
    const number = this.number();
    if (number !== undefined) {
      return number;
    }
    const word = this.word();
    if (!word) {
      throw new Failed('a value is expected', this.at);
    }
    return word === 'None' ? null : word === 'true' ? true : word === 'false' ? false : word;
  }
  /* what may follow a file or a path in a list: the offset of a layer in parentheses, which is passed over */
  private afterItem(): void {
    const from = this.at;
    this.skip(false);
    if (this.peek() === '(') {
      this.balanced('(', ')');
    } else {
      this.at = from;
    }
  }
  balanced(open: string, close: string): void {
    const from = this.at;
    let depth = 0;
    while (!this.done) {
      const char = this.peek();
      if (char === '"' || char === "'") {
        this.string();
        continue;
      }
      if (char === '#') {
        this.skip(false);
        continue;
      }
      this.at++;
      if (char === open) {
        depth++;
      } else if (char === close && --depth === 0) {
        return;
      }
    }
    throw new Failed(`"${open}" is not closed`, from);
  }
  private tuple(): UsdTuple {
    this.at++;
    const tuple: UsdValue[] = [];
    for (;;) {
      this.skip();
      if (this.take(')')) {
        return { tuple };
      }
      tuple.push(this.value());
      this.skip();
      if (!this.take(',') && this.peek() !== ')') {
        throw new Failed('"," or ")" is expected in a tuple', this.at);
      }
    }
  }
  private list(): UsdValue {
    const from = this.at;
    this.at++;
    /* a list of numbers, or of tuples of numbers, is read without making a thing of each */
    const numbers: number[] = [];
    let width = 0;
    const { text } = this;
    fast: for (;;) {
      this.skipFast();
      const char = text[this.at];
      if (char === ']') {
        if (!numbers.length) {
          break;
        }
        this.at++;
        return { numbers, width: width || 1 };
      }
      if (char === '(') {
        this.at++;
        let count = 0;
        for (;;) {
          this.skipFast();
          const number = this.number();
          if (number === undefined) {
            break fast;
          }
          numbers.push(number);
          count++;
          this.skipFast();
          if (text[this.at] === ',') {
            this.at++;
          } else if (text[this.at] === ')') {
            this.at++;
            break;
          } else {
            break fast;
          }
        }
        if (width && width !== count) {
          break;
        }
        width = count;
      } else {
        const number = width > 1 ? undefined : this.number();
        if (number === undefined) {
          break;
        }
        numbers.push(number);
        width = 1;
      }
      this.skipFast();
      if (text[this.at] === ',') {
        this.at++;
      } else if (text[this.at] !== ']') {
        break;
      }
    }
    /* anything else: read again as a list of values */
    this.at = from + 1;
    const list: UsdValue[] = [];
    for (;;) {
      this.skip();
      if (this.take(']')) {
        return list;
      }
      list.push(this.value());
      this.skip();
      if (!this.take(',') && this.peek() !== ']') {
        throw new Failed('"," or "]" is expected in a list', this.at);
      }
    }
  }
  private skipFast(): void {
    const { text } = this;
    for (;;) {
      const code = text.charCodeAt(this.at);
      if (code === 32 || code === 10 || code === 13 || code === 9) {
        this.at++;
      } else if (code === 35) {
        this.skip();
      } else {
        return;
      }
    }
  }
  /* { string colour = "red"; dictionary more = { … } }, and the time samples { 0: (0, 0, 0), 24: (1, 0, 0) } */
  private dictionary(): UsdDictionary {
    this.at++;
    const dictionary: Record<string, UsdValue> = {};
    for (;;) {
      this.skip();
      if (this.take('}')) {
        return { dictionary };
      }
      const from = this.at;
      const number = this.number();
      if (number !== undefined && (this.skip(false), this.take(':'))) {
        dictionary[String(number)] = this.value();
      } else {
        this.at = from;
        let name: string;
        if (this.peek() === '"' || this.peek() === "'") {
          name = this.string();
        } else {
          this.word();
          if (this.take('[')) {
            this.expect(']', 'after "["');
          }
          this.skip(false);
          name = this.peek() === '"' || this.peek() === "'" ? this.string() : this.word();
        }
        if (!name) {
          throw new Failed('an entry of a dictionary is expected', this.at);
        }
        this.skip(false);
        if (!this.take('=') && !this.take(':')) {
          throw new Failed(`"=" is missing after ${name}`, this.at);
        }
        dictionary[name] = this.value();
      }
      this.skip();
      this.take(',');
    }
  }

  /* ( "a comment"  kind = "component"  prepend references = @a.usda@ ) */
  metadata(): { entries: UsdMeta[]; span: Span } {
    const start = this.at;
    this.at++;
    const entries: UsdMeta[] = [];
    for (;;) {
      this.skip();
      if (this.done) {
        throw new Failed('"(" is not closed', start);
      }
      if (this.take(')')) {
        return { entries, span: { start, end: this.at } };
      }
      const from = this.at;
      if (this.peek() === '"' || this.peek() === "'") {
        const value = this.string();
        entries.push({
          name: 'comment',
          value,
          span: { start: from, end: this.at },
          valueSpan: { start: from, end: this.at },
          line: this.lineOf(from).line,
        });
        continue;
      }
      let name = this.word();
      let listOp: ListOp | undefined;
      this.skip(false);
      if (LIST_OPS.has(name) && /[A-Za-z_]/.test(this.peek())) {
        listOp = name as ListOp;
        name = this.word();
        this.skip(false);
      }
      if (!name) {
        throw new Failed('the name of a piece of metadata is expected', this.at);
      }
      if (!this.take('=')) {
        throw new Failed(`"=" is missing after ${name}`, this.at);
      }
      this.skip(false);
      const valueStart = this.at;
      const value = this.value();
      entries.push({
        name,
        ...(listOp ? { listOp } : {}),
        value,
        span: { start: from, end: this.at },
        valueSpan: { start: valueStart, end: this.at },
        line: this.lineOf(from).line,
      });
    }
  }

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
interface Body {
  properties: UsdProperty[];
  children: UsdPrim[];
  variantSets: UsdVariantSet[];
}
const sentence = (message: string): string => message.charAt(0).toUpperCase() + message.slice(1);

/** A layer from its text. It never throws: what cannot be read is among its findings. */
export function readUsd(text: string): UsdLayer {
  const reader = new Reader(text);
  let version = '';
  const header = /^#usda[ \t]+(\S+)/.exec(text);
  if (header) {
    version = header[1] ?? '';
  } else if (text.trim()) {
    reader.found(
      'error',
      text.startsWith('PXR-USDC') || text.startsWith('PK')
        ? 'This is a binary USD file: only the text form (.usda) is read and changed here'
        : 'The first line of a USD text file is "#usda 1.0"',
      0,
    );
  }
  let metadata: UsdMeta[] = [];
  let metaSpan: Span | undefined;
  reader.skip();
  if (reader.peek() === '(') {
    const from = reader.at;
    try {
      ({ entries: metadata, span: metaSpan } = reader.metadata());
    } catch (error) {
      if (!(error instanceof Failed)) {
        throw error;
      }
      reader.found('error', sentence(error.message), error.at);
      /* on after the metadata, as far as its parentheses can be followed */
      reader.at = from;
      try {
        reader.balanced('(', ')');
      } catch {
        reader.at = text.length;
      }
    }
  }
  const { children } = reader.body('', false, true);
  const byPath = new Map<string, UsdPrim>();
  const twice = (prims: readonly UsdPrim[]): void => {
    for (const prim of prims) {
      if (byPath.has(prim.path) && !prim.inVariant) {
        reader.found(
          'error',
          `Two prims are called "${prim.name}" under the same prim`,
          prim.nameSpan.start,
          prim.path,
        );
      } else if (!byPath.has(prim.path)) {
        byPath.set(prim.path, prim);
      }
      twice(prim.children);
      for (const set of prim.variantSets) {
        for (const variant of set.variants) {
          twice(variant.children);
        }
      }
    }
  };
  twice(children);
  return {
    text,
    version,
    metadata,
    ...(metaSpan ? { metaSpan } : {}),
    prims: children,
    byPath,
    findings: reader.findings,
  };
}

/** Every prim of a layer that is written outside a variant, a parent before its children. */
export function eachPrim(layer: UsdLayer): UsdPrim[] {
  const all: UsdPrim[] = [];
  const walk = (prims: readonly UsdPrim[]): void => {
    for (const prim of prims) {
      all.push(prim);
      walk(prim.children);
    }
  };
  walk(layer.prims);
  return all;
}
export const parentPath = (path: string): string => path.slice(0, path.lastIndexOf('/'));
export const nameOfPath = (path: string): string => path.slice(path.lastIndexOf('/') + 1);
