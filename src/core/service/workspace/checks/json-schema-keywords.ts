/* The keywords of a JSON Schema that say something of a value without another schema (json-schema.ts has the others): its
   type, what it is equal to, its limits, its pattern and the keys it has to have. Each is read once, as a function that
   a value is then held to. */

/** What a schema does not allow: the keyword that says so, where in the value (a JSON Pointer), what the keyword names,
    and it in words, for a keyword whose reader has no better ones. */
export interface SchemaError {
  readonly keyword: string;
  readonly at: string;
  readonly params: Readonly<Record<string, unknown>>;
  readonly message: string;
}
export type Schema = boolean | Readonly<Record<string, unknown>>;
export type Fields = Readonly<Record<string, unknown>>;

export const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const same = (one: unknown, other: unknown): boolean => one === other || JSON.stringify(one) === JSON.stringify(other);
export const pointed = (name: string): string => name.replaceAll('~', '~0').replaceAll('/', '~1');
export const schemasIn = (value: unknown): readonly Schema[] => (Array.isArray(value) ? (value as Schema[]) : []);
export const fieldsIn = (value: unknown): Fields => (isFields(value) ? value : {});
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

/* one schema held to one value: what it does not allow, and the keys of the value that it says something of */
export class Held {
  readonly errors: SchemaError[] = [];
  readonly value: unknown;
  readonly at: string;
  private keys: Set<string> | undefined;

  constructor(value: unknown, at: string) {
    this.value = value;
    this.at = at;
  }
  says(keyword: string, message: string, params: Fields = {}): void {
    this.errors.push({ keyword, at: this.at, params, message });
  }
  know(key: string): void {
    this.keys ??= new Set();
    this.keys.add(key);
  }
  knows(key: string): boolean {
    return !!this.keys?.has(key);
  }
  /* takes what was found in a value in this one */
  finds(held: Held): void {
    for (const error of held.errors) {
      this.errors.push(error);
    }
  }
  /* takes what a schema beside this one came to */
  takes(held: Held): void {
    this.finds(held);
    for (const key of held.keys ?? []) {
      this.know(key);
    }
  }
}
/* what one keyword of a schema, or a few that belong together, do with a value */
export type Step = (held: Held) => void;
/* ---- the keywords that say something of the value by itself --------------------------------------------------- */

/** The type a value has to have. */
export function typed({ type }: Fields): Step[] {
  const types = typeof type === 'string' ? [type] : namesIn(type);
  const fits = types.map(one => IS[one]);
  return types.length
    ? [
        held => {
          if (!fits.some(one => one?.(held.value))) {
            held.says('type', `must be ${types.join(',')}`);
          }
        },
      ]
    : [];
}
/** What a value has to be equal to. */
export function named(schema: Fields): Step[] {
  const steps: Step[] = [];
  const { enum: allowed, const: only } = schema;
  if (Array.isArray(allowed)) {
    steps.push(held => {
      if (!allowed.some(one => same(one, held.value))) {
        held.says('enum', 'must be equal to one of the allowed values', { allowedValues: allowed });
      }
    });
  }
  if ('const' in schema) {
    steps.push(held => {
      if (!same(only, held.value)) {
        held.says('const', 'must be equal to constant', { allowedValue: only });
      }
    });
  }
  return steps;
}
/** The limits of a value. */
export function limited(schema: Fields): Step[] {
  return Object.entries(LIMITS).flatMap(([keyword, limit]): Step[] => {
    const stated = schema[keyword];
    return typeof stated === 'number'
      ? [
          held => {
            const measure = limit.of(held.value);
            if (measure !== undefined && !limit.within(measure, stated)) {
              held.says(keyword, limit.says(stated));
            }
          },
        ]
      : [];
  });
}
/** The pattern of a text. */
export function patterned({ pattern }: Fields): Step[] {
  if (typeof pattern !== 'string') {
    return [];
  }
  const fits = new RegExp(pattern, 'u');
  return [
    held => {
      if (typeof held.value === 'string' && !fits.test(held.value)) {
        held.says('pattern', `must match pattern "${pattern}"`);
      }
    },
  ];
}
/** The keys an object has to have. */
export function needed(schema: Fields): Step[] {
  const required = namesIn(schema.required);
  const dependent = Object.entries(fieldsIn(schema.dependentRequired));
  if (!required.length && !dependent.length) {
    return [];
  }
  return [
    held => {
      const { value } = held;
      if (!isFields(value)) {
        return;
      }
      for (const name of required) {
        if (!Object.hasOwn(value, name)) {
          held.says('required', `must have required property '${name}'`, { missingProperty: name });
        }
      }
      for (const [name, others] of dependent) {
        for (const other of Object.hasOwn(value, name) ? namesIn(others) : []) {
          if (!Object.hasOwn(value, other)) {
            held.says('dependentRequired', `must have property ${other} when property ${name} is present`);
          }
        }
      }
    },
  ];
}
