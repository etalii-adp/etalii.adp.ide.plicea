/* Holds a value to a JSON Schema (2020-12) by reading the schema as it goes, and not by making a function of it, which
   the content security policy of a page forbids: so the service checks the same wherever it runs, in the program, in
   the online version and for a guest. A keyword it does not know says nothing; test/unit/json-schema.test.ts holds it
   to every schema of the tools, and to what Ajv says of the same values. */

/** What a schema does not allow: the keyword that says so, where in the value (a JSON Pointer), what the keyword names,
    and it in words, for a keyword whose reader has no better ones. */
export interface SchemaError {
  readonly keyword: string;
  readonly at: string;
  readonly params: Readonly<Record<string, unknown>>;
  readonly message: string;
}
type Schema = boolean | Readonly<Record<string, unknown>>;
type Fields = Readonly<Record<string, unknown>>;

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const same = (one: unknown, other: unknown): boolean => one === other || JSON.stringify(one) === JSON.stringify(other);
const pointed = (name: string): string => name.replaceAll('~', '~0').replaceAll('/', '~1');
const schemasIn = (value: unknown): readonly Schema[] => (Array.isArray(value) ? (value as Schema[]) : []);
const fieldsIn = (value: unknown): Fields => (isFields(value) ? value : {});
const namesIn = (value: unknown): readonly string[] => (Array.isArray(value) ? (value as string[]) : []);

/* whether a value is of a type as JSON Schema names them */
const IS: Readonly<Record<string, (value: unknown) => boolean>> = {
  string: value => typeof value === 'string',
  number: value => typeof value === 'number',
  integer: value => Number.isInteger(value),
  boolean: value => typeof value === 'boolean',
  null: value => value === null,
  array: value => Array.isArray(value),
  object: isFields,
};

/* the limits of a number, of the length of a text, and of how many a list or an object holds: each by its keyword,
   with what is measured and whether a measure is within it */
interface Limit {
  readonly of: (value: unknown) => number | undefined;
  readonly within: (measure: number, limit: number) => boolean;
  readonly says: (limit: number) => string;
}
const numberOf = (value: unknown): number | undefined => (typeof value === 'number' ? value : undefined);
const lengthOf = (value: unknown): number | undefined =>
  typeof value === 'string' ? Array.from(value).length : undefined;
const itemsOf = (value: unknown): number | undefined => (Array.isArray(value) ? value.length : undefined);
const countOf = (value: unknown): number | undefined => (isFields(value) ? Object.keys(value).length : undefined);
const least = (measure: number, limit: number): boolean => measure >= limit;
const most = (measure: number, limit: number): boolean => measure <= limit;
const fewer = (what: string) => (limit: number) => `must NOT have fewer than ${limit} ${what}`;
const more = (what: string) => (limit: number) => `must NOT have more than ${limit} ${what}`;
const LIMITS: Readonly<Record<string, Limit>> = {
  minimum: { of: numberOf, within: least, says: limit => `must be >= ${limit}` },
  maximum: { of: numberOf, within: most, says: limit => `must be <= ${limit}` },
  exclusiveMinimum: { of: numberOf, within: (one, limit) => one > limit, says: limit => `must be > ${limit}` },
  exclusiveMaximum: { of: numberOf, within: (one, limit) => one < limit, says: limit => `must be < ${limit}` },
  multipleOf: {
    of: numberOf,
    within: (one, limit) => Number.isInteger(one / limit),
    says: limit => `must be multiple of ${limit}`,
  },
  minLength: { of: lengthOf, within: least, says: fewer('characters') },
  maxLength: { of: lengthOf, within: most, says: more('characters') },
  minItems: { of: itemsOf, within: least, says: fewer('items') },
  maxItems: { of: itemsOf, within: most, says: more('items') },
  minProperties: { of: countOf, within: least, says: fewer('properties') },
  maxProperties: { of: countOf, within: most, says: more('properties') },
};

/* what a schema came to for a value: what it does not allow, and the keys of it that it says something of */
interface Held {
  readonly errors: SchemaError[];
  readonly known: Set<string>;
}
/* one schema held to one value, as its keywords are read one after the other */
interface Reading extends Held {
  readonly schema: Fields;
  readonly base: string;
  readonly value: unknown;
  readonly at: string;
  readonly says: (keyword: string, message: string, params?: Fields) => void;
  /* takes what a schema beside this one came to */
  readonly takes: (held: Held) => void;
}

/** The schemas a value may be held to, by their $id; one may refer to another. */
export class Schemas {
  private readonly byId = new Map<string, Fields>();
  private readonly patterns = new Map<string, RegExp>();

  has(id: string): boolean {
    return this.byId.has(id);
  }
  add(id: string, schema: object): void {
    this.byId.set(id, schema as Fields);
  }
  /** What the schema of an $id does not allow in a value. Throws where the schema refers to what is not there. */
  errors(id: string, value: unknown): readonly SchemaError[] {
    return this.held({ $ref: id }, id, value, '').errors;
  }

  private held(schema: Schema, base: string, value: unknown, at: string): Held {
    const errors: SchemaError[] = [];
    const known = new Set<string>();
    const says: Reading['says'] = (keyword, message, params = {}) => {
      errors.push({ keyword, at, params, message });
    };
    if (typeof schema === 'boolean') {
      if (!schema) {
        says('false schema', 'boolean schema is false');
      }
      return { errors, known };
    }
    const takes = (held: Held): void => {
      errors.push(...held.errors);
      for (const key of held.known) {
        known.add(key);
      }
    };
    const reading: Reading = { errors, known, schema, base, value, at, says, takes };
    this.referred(reading);
    this.valued(reading);
    if (Array.isArray(value)) {
      this.listed(reading, value);
    }
    this.combined(reading);
    if (isFields(value)) {
      this.keyed(reading, value);
    }
    return { errors, known };
  }

  /* what $ref leads to, which holds beside what stands with it */
  private referred({ schema, base, value, at, takes }: Reading): void {
    if (typeof schema.$ref !== 'string') {
      return;
    }
    const [id = '', place = ''] = new URL(schema.$ref, base).href.split('#');
    let led: unknown = this.byId.get(id);
    for (const part of decodeURIComponent(place).split('/').slice(1)) {
      led = fieldsIn(led)[part.replaceAll('~1', '/').replaceAll('~0', '~')];
    }
    if (led === undefined) {
      throw new Error(`The schema ${base} refers to ${schema.$ref}, which is not there.`);
    }
    takes(this.held(led as Schema, id, value, at));
  }
  /* what is said of the value by itself */
  private valued({ schema, value, says }: Reading): void {
    const types = typeof schema.type === 'string' ? [schema.type] : namesIn(schema.type);
    if (types.length && !types.some(type => IS[type]?.(value))) {
      says('type', `must be ${types.join(',')}`);
    }
    if (Array.isArray(schema.enum) && !schema.enum.some(one => same(one, value))) {
      says('enum', 'must be equal to one of the allowed values', { allowedValues: schema.enum });
    }
    if ('const' in schema && !same(schema.const, value)) {
      says('const', 'must be equal to constant', { allowedValue: schema.const });
    }
    for (const [keyword, limit] of Object.entries(LIMITS)) {
      const stated = schema[keyword];
      const measure = typeof stated === 'number' ? limit.of(value) : undefined;
      if (typeof stated === 'number' && measure !== undefined && !limit.within(measure, stated)) {
        says(keyword, limit.says(stated));
      }
    }
    if (typeof schema.pattern === 'string' && typeof value === 'string' && !this.pattern(schema.pattern).test(value)) {
      says('pattern', `must match pattern "${schema.pattern}"`);
    }
  }
  private pattern(text: string): RegExp {
    const pattern = this.patterns.get(text) ?? new RegExp(text, 'u');
    this.patterns.set(text, pattern);
    return pattern;
  }
  private listed({ schema, base, at, says, errors }: Reading, value: readonly unknown[]): void {
    const first = schemasIn(schema.prefixItems);
    for (const [index, one] of value.entries()) {
      const of = index < first.length ? first[index] : (schema.items as Schema | undefined);
      if (of !== undefined) {
        errors.push(...this.held(of, base, one, `${at}/${index}`).errors);
      }
    }
    if (schema.uniqueItems === true && new Set(value.map(one => JSON.stringify(one))).size < value.length) {
      says('uniqueItems', 'must NOT have duplicate items');
    }
    const { contains } = schema;
    if (
      contains !== undefined &&
      !value.some(one => !this.held(contains as Schema, base, one, at).errors.length) &&
      schema.minContains !== 0
    ) {
      says('contains', 'must contain at least 1 valid item(s)');
    }
  }
  /* the schemas a schema is made of: of those a value may fit, only what it fits says which keys are known */
  private combined({ schema, base, value, at, says, takes, errors }: Reading): void {
    const by = (one: Schema): Held => this.held(one, base, value, at);
    for (const one of schemasIn(schema.allOf)) {
      takes(by(one));
    }
    for (const keyword of ['anyOf', 'oneOf'] as const) {
      const forms = schemasIn(schema[keyword]).map(by);
      const fits = forms.filter(one => !one.errors.length);
      for (const one of fits) {
        takes(one);
      }
      if (forms.length && (keyword === 'anyOf' ? !fits.length : fits.length !== 1)) {
        errors.push(...forms.flatMap(one => one.errors));
        says(keyword, keyword === 'anyOf' ? 'must match a schema in anyOf' : 'must match exactly one schema in oneOf');
      }
    }
    if (schema.not !== undefined && !by(schema.not as Schema).errors.length) {
      says('not', 'must NOT be valid');
    }
    if (schema.if !== undefined) {
      const asked = by(schema.if as Schema);
      const fits = !asked.errors.length;
      if (fits) {
        takes(asked);
      }
      const then = fits ? schema.then : schema.else;
      if (then !== undefined) {
        takes(by(then as Schema));
      }
    }
  }
  private keyed(reading: Reading, value: Fields): void {
    const { schema, base, at, says, takes, errors, known } = reading;
    const keys = Object.keys(value);
    for (const name of namesIn(schema.required)) {
      if (!Object.hasOwn(value, name)) {
        says('required', `must have required property '${name}'`, { missingProperty: name });
      }
    }
    for (const [name, needed] of Object.entries(fieldsIn(schema.dependentRequired))) {
      for (const other of Object.hasOwn(value, name) ? namesIn(needed) : []) {
        if (!Object.hasOwn(value, other)) {
          says('dependentRequired', `must have property ${other} when property ${name} is present`);
        }
      }
    }
    for (const [name, one] of Object.entries(fieldsIn(schema.dependentSchemas))) {
      if (Object.hasOwn(value, name)) {
        takes(this.held(one as Schema, base, value, at));
      }
    }
    if (schema.propertyNames !== undefined) {
      for (const key of keys) {
        const held = this.held(schema.propertyNames as Schema, base, key, at);
        if (held.errors.length) {
          errors.push(...held.errors);
          says('propertyNames', 'property name must be valid', { propertyName: key });
        }
      }
    }
    const own = fieldsIn(schema.properties);
    const matching = Object.entries(fieldsIn(schema.patternProperties));
    const others = new Set(keys);
    const holds = (key: string, one: unknown): void => {
      others.delete(key);
      known.add(key);
      errors.push(...this.held(one as Schema, base, value[key], `${at}/${pointed(key)}`).errors);
    };
    for (const key of keys) {
      if (Object.hasOwn(own, key)) {
        holds(key, own[key]);
      }
      for (const [pattern, one] of matching) {
        if (this.pattern(pattern).test(key)) {
          holds(key, one);
        }
      }
    }
    /* the keys nothing beside the keyword says anything of, and then those nothing at all does */
    this.rest(reading, 'additionalProperties', [...others], holds);
    this.rest(
      reading,
      'unevaluatedProperties',
      keys.filter(key => !known.has(key)),
      holds,
    );
  }
  private rest(
    { schema, says }: Reading,
    keyword: 'additionalProperties' | 'unevaluatedProperties',
    keys: readonly string[],
    holds: (key: string, one: unknown) => void,
  ): void {
    const of = schema[keyword];
    for (const key of of === undefined ? [] : keys) {
      if (of === false) {
        says(keyword, `must NOT have ${keyword === 'additionalProperties' ? 'additional' : 'unevaluated'} properties`, {
          [keyword === 'additionalProperties' ? 'additionalProperty' : 'unevaluatedProperty']: key,
        });
      } else {
        holds(key, of);
      }
    }
  }
}
