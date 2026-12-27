/* The JSON of a notebook as text with places (etalii.adp spec 123, research R1): every value with the span of its text,
   and every member of an object with the span of its key, so that a change is a splice of the text and everything a
   change does not touch stays byte for byte as it was, its layout, its order of keys and its numbers included. A text
   that is no JSON answers the place of its first fault. Nothing here reads a disk. */

export interface Span {
  readonly start: number;
  readonly end: number;
}

export type JValue = JObject | JArray | JString | JNumber | JLiteral;

export interface JObject extends Span {
  readonly kind: 'object';
  readonly members: readonly JMember[];
}
export interface JMember {
  readonly key: string;
  readonly keySpan: Span;
  readonly value: JValue;
}
export interface JArray extends Span {
  readonly kind: 'array';
  readonly items: readonly JValue[];
}
export interface JString extends Span {
  readonly kind: 'string';
  readonly value: string;
}
export interface JNumber extends Span {
  readonly kind: 'number';
  readonly value: number;
}
export interface JLiteral extends Span {
  readonly kind: 'literal';
  readonly value: boolean | null;
}

export interface Fault {
  readonly message: string;
  readonly at: number;
}

export interface Parsed {
  readonly text: string;
  readonly root?: JValue;
  readonly fault?: Fault;
}

class Refused extends Error {
  readonly at: number;

  constructor(message: string, at: number) {
    super(message);
    this.at = at;
  }
}

/** Reads a text of JSON with the place of every value; a text that is no JSON answers where it stops being so. */
export function parseJson(text: string): Parsed {
  const reader = new Reader(text);
  try {
    reader.space();
    const root = reader.value();
    reader.space();
    if (reader.at < text.length) {
      throw new Refused('there is more after the end of the notebook', reader.at);
    }
    return { text, root };
  } catch (error) {
    if (error instanceof Refused) {
      return { text, fault: { message: error.message, at: error.at } };
    }
    throw error;
  }
}

class Reader {
  at = 0;
  readonly text: string;

  constructor(text: string) {
    this.text = text;
  }

  space(): void {
    const text = this.text;
    while (this.at < text.length) {
      const c = text.charCodeAt(this.at);
      if (c === 32 || c === 10 || c === 13 || c === 9) {
        this.at++;
      } else {
        break;
      }
    }
  }

  value(): JValue {
    const c = this.text[this.at];
    if (c === '{') {
      return this.object();
    }
    if (c === '[') {
      return this.array();
    }
    if (c === '"') {
      return this.string();
    }
    if (c === '-' || (c !== undefined && c >= '0' && c <= '9')) {
      return this.number();
    }
    for (const [word, value] of [
      ['true', true],
      ['false', false],
      ['null', null],
    ] as const) {
      if (this.text.startsWith(word, this.at)) {
        const start = this.at;
        this.at += word.length;
        return { kind: 'literal', value, start, end: this.at };
      }
    }
    if (c === undefined) {
      throw new Refused('the notebook ends where a value was expected', this.at);
    }
    throw new Refused(`a value was expected, not ${JSON.stringify(c)}`, this.at);
  }

  object(): JObject {
    const start = this.at++;
    const members: JMember[] = [];
    this.space();
    if (this.text[this.at] === '}') {
      this.at++;
      return { kind: 'object', members, start, end: this.at };
    }
    for (;;) {
      this.space();
      if (this.text[this.at] !== '"') {
        throw new Refused('a key in double quotes was expected', this.at);
      }
      const key = this.string();
      this.space();
      if (this.text[this.at] !== ':') {
        throw new Refused(`a colon was expected after the key "${key.value}"`, this.at);
      }
      this.at++;
      this.space();
      const value = this.value();
      members.push({ key: key.value, keySpan: { start: key.start, end: key.end }, value });
      this.space();
      const next = this.text[this.at];
      if (next === ',') {
        this.at++;
        continue;
      }
      if (next === '}') {
        this.at++;
        return { kind: 'object', members, start, end: this.at };
      }
      throw new Refused('a comma or a closing brace was expected', this.at);
    }
  }

  array(): JArray {
    const start = this.at++;
    const items: JValue[] = [];
    this.space();
    if (this.text[this.at] === ']') {
      this.at++;
      return { kind: 'array', items, start, end: this.at };
    }
    for (;;) {
      this.space();
      items.push(this.value());
      this.space();
      const next = this.text[this.at];
      if (next === ',') {
        this.at++;
        continue;
      }
      if (next === ']') {
        this.at++;
        return { kind: 'array', items, start, end: this.at };
      }
      throw new Refused('a comma or a closing bracket was expected', this.at);
    }
  }

  string(): JString {
    const start = this.at++;
    const text = this.text;
    let value = '';
    let from = this.at;
    for (;;) {
      if (this.at >= text.length) {
        throw new Refused('a string is not closed', start);
      }
      const c = text.charCodeAt(this.at);
      if (c === 34) {
        value += text.slice(from, this.at);
        this.at++;
        return { kind: 'string', value, start, end: this.at };
      }
      if (c < 32) {
        throw new Refused('a string holds a control character that is not escaped', this.at);
      }
      if (c === 92) {
        value += text.slice(from, this.at);
        const e = text[this.at + 1];
        const simple: Readonly<Record<string, string>> = {
          '"': '"',
          '\\': '\\',
          '/': '/',
          b: '\b',
          f: '\f',
          n: '\n',
          r: '\r',
          t: '\t',
        };
        if (e !== undefined && e in simple) {
          value += simple[e];
          this.at += 2;
        } else if (e === 'u') {
          const hex = text.slice(this.at + 2, this.at + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) {
            throw new Refused('an escape \\u needs four hexadecimal digits', this.at);
          }
          value += String.fromCharCode(Number.parseInt(hex, 16));
          this.at += 6;
        } else {
          throw new Refused('an unknown escape in a string', this.at);
        }
        from = this.at;
        continue;
      }
      this.at++;
    }
  }

  number(): JNumber {
    const start = this.at;
    const match = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(this.text.slice(start, start + 400));
    if (!match) {
      throw new Refused('a number is not written as JSON writes one', start);
    }
    this.at += match[0].length;
    return { kind: 'number', value: Number(match[0]), start, end: this.at };
  }
}

/** The member of an object by its key, where it has one. */
export const memberOf = (value: JValue | undefined, key: string): JMember | undefined =>
  value?.kind === 'object' ? value.members.find(member => member.key === key) : undefined;

/** The value of an object's member by its key. */
export const fieldOf = (value: JValue | undefined, key: string): JValue | undefined => memberOf(value, key)?.value;

/** The plain value of a part of the tree, as JSON.parse would give it. */
export function plainOf(value: JValue): unknown {
  switch (value.kind) {
    case 'object': {
      const out: Record<string, unknown> = {};
      for (const member of value.members) {
        out[member.key] = plainOf(member.value);
      }
      return out;
    }
    case 'array':
      return value.items.map(plainOf);
    default:
      return value.value;
  }
}

/** The value at a JSON pointer (/cells/3/source), or the nearest of its parents that is there, with how far it got. */
export function atPointer(root: JValue, pointer: string): { value: JValue; whole: boolean } {
  let value = root;
  const steps = pointer
    .split('/')
    .slice(1)
    .map(step => step.replace(/~1/g, '/').replace(/~0/g, '~'));
  for (const step of steps) {
    const next: JValue | undefined =
      value.kind === 'object'
        ? fieldOf(value, step)
        : value.kind === 'array' && /^\d+$/.test(step)
          ? value.items[Number(step)]
          : undefined;
    if (!next) {
      return { value, whole: false };
    }
    value = next;
  }
  return { value, whole: true };
}

/** The line and column (both from 1) of an offset of a text. */
export function placeOf(text: string, at: number): { line: number; column: number } {
  let line = 1;
  let start = 0;
  for (let i = text.indexOf('\n'); i !== -1 && i < at; i = text.indexOf('\n', i + 1)) {
    line++;
    start = i + 1;
  }
  return { line, column: at - start + 1 };
}
