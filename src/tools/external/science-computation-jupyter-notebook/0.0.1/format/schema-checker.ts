/* Checks a notebook against the JSON Schema of its format. */
import { textOrder } from '../../../../../core/platform/texts/order';
import { CHECKING, DESCRIBING, DRAFT_4, type Schema, type SchemaError, escape, fits } from './schema';

const equal = (a: unknown, b: unknown): boolean => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const sorted = (value: unknown): unknown =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(
        Object.keys(value)
          .sort(textOrder)
          .map(key => [key, sorted((value as Record<string, unknown>)[key])]),
      )
    : Array.isArray(value)
      ? value.map(sorted)
      : value;

/** A checker of one schema; check answers what the value breaks, none where it is valid. */
export class SchemaChecker {
  private readonly patterns = new Map<string, RegExp>();
  private readonly root: Schema;

  constructor(root: Schema) {
    this.root = root;

    this.known(root, '#');
  }

  /* every keyword of the schema is one this reads or one that only describes */
  private known(schema: unknown, at: string): void {
    if (typeof schema === 'boolean' || !schema || typeof schema !== 'object') {
      return;
    }
    for (const [keyword, value] of Object.entries(schema)) {
      if (keyword === 'definitions') {
        this.definitions(value, `${at}/definitions`);
        continue;
      }
      if (DESCRIBING.has(keyword) || !DRAFT_4.has(keyword)) {
        continue;
      }
      if (!CHECKING.has(keyword)) {
        throw new Error(`The notebook's schema asks ${keyword} at ${at}, which is not read.`);
      }
      if (keyword === 'properties' || keyword === 'patternProperties') {
        for (const [name, inner] of Object.entries(value as object)) {
          this.known(inner, `${at}/${keyword}/${name}`);
        }
      } else if (keyword === 'oneOf') {
        (value as unknown[]).forEach((inner, i) => {
          this.known(inner, `${at}/oneOf/${i}`);
        });
      } else if (keyword === 'items' || keyword === 'additionalProperties' || keyword === 'not') {
        this.known(value, `${at}/${keyword}`);
      }
    }
  }
  /* definitions may be grouped (#/definitions/misc/mimebundle): a group is an object of schemas */
  private definitions(value: unknown, at: string): void {
    if (!value || typeof value !== 'object') {
      return;
    }
    for (const [name, inner] of Object.entries<unknown>(value as Record<string, unknown>)) {
      const keys = inner && typeof inner === 'object' ? Object.keys(inner) : [];
      const isSchema = keys.some(key => CHECKING.has(key) || DESCRIBING.has(key));
      if (isSchema) {
        this.known(inner, `${at}/${name}`);
      } else {
        this.definitions(inner, `${at}/${name}`);
      }
    }
  }

  private resolve(ref: string): Schema {
    if (!ref.startsWith('#')) {
      throw new Error(`The notebook's schema refers to ${ref}, outside itself.`);
    }
    let at: unknown = this.root;
    for (const step of ref.slice(1).split('/').slice(1)) {
      at = (at as Record<string, unknown> | undefined)?.[step.replace(/~1/g, '/').replace(/~0/g, '~')];
      if (at === undefined) {
        throw new Error(`The notebook's schema refers to ${ref}, which it does not have.`);
      }
    }
    return at as Schema;
  }

  private pattern(source: string): RegExp {
    let found = this.patterns.get(source);
    if (!found) {
      found = new RegExp(source, 'u');
      this.patterns.set(source, found);
    }
    return found;
  }

  check(value: unknown): SchemaError[] {
    const errors: SchemaError[] = [];
    this.at(value, this.root, '', '#', errors);
    return errors;
  }

  /* The errors of a value, in the order of the schema's own keywords, as jsonschema finds them: nbformat narrows a cell
     or an output that fits none of its shapes to the first error of the shape its type names. */
  private at(value: unknown, schema: Schema, path: string, schemaPath: string, out: SchemaError[]): void {
    if (schema === true) {
      return;
    }
    if (schema === false) {
      out.push({ path, keyword: 'false', schemaPath, message: 'is not allowed here' });
      return;
    }
    const s = schema as Record<string, unknown>;
    if (typeof s.$ref === 'string') {
      /* in draft-04 a $ref stands for the whole schema it is in */
      this.at(value, this.resolve(s.$ref), path, s.$ref, out);
      return;
    }
    const by = new Map<string, SchemaError[]>();
    const into = (keyword: string): SchemaError[] => {
      let found = by.get(keyword);
      if (!found) {
        by.set(keyword, (found = []));
      }
      return found;
    };
    if (s.type !== undefined) {
      const types = Array.isArray(s.type) ? (s.type as string[]) : [s.type as string];
      if (!types.some(type => fits(value, type))) {
        out.push({
          path,
          keyword: 'type',
          schemaPath: `${schemaPath}/type`,
          message: `must be ${types.join(' or ')}`,
        });
        return;
      }
    }
    if (Array.isArray(s.enum) && !s.enum.some(one => equal(one, value))) {
      into('enum').push({
        path,
        keyword: 'enum',
        schemaPath: `${schemaPath}/enum`,
        message: `must be one of ${s.enum.map(one => JSON.stringify(one)).join(', ')}`,
      });
    }
    if (typeof value === 'string') {
      if (typeof s.minLength === 'number' && Array.from(value).length < s.minLength) {
        into('minLength').push({
          path,
          keyword: 'minLength',
          schemaPath: `${schemaPath}/minLength`,
          message: `must have at least ${s.minLength} characters`,
        });
      }
      if (typeof s.maxLength === 'number' && Array.from(value).length > s.maxLength) {
        into('maxLength').push({
          path,
          keyword: 'maxLength',
          schemaPath: `${schemaPath}/maxLength`,
          message: `must have at most ${s.maxLength} characters`,
        });
      }
      if (typeof s.pattern === 'string' && !this.pattern(s.pattern).test(value)) {
        into('pattern').push({
          path,
          keyword: 'pattern',
          schemaPath: `${schemaPath}/pattern`,
          message: `must match ${s.pattern}`,
        });
      }
    }
    if (typeof value === 'number') {
      if (typeof s.minimum === 'number' && value < s.minimum) {
        into('minimum').push({
          path,
          keyword: 'minimum',
          schemaPath: `${schemaPath}/minimum`,
          message: `must be ${s.minimum} or more`,
        });
      }
      if (typeof s.maximum === 'number' && value > s.maximum) {
        into('maximum').push({
          path,
          keyword: 'maximum',
          schemaPath: `${schemaPath}/maximum`,
          message: `must be ${s.maximum} or less`,
        });
      }
    }
    if (Array.isArray(value)) {
      if (s.items !== undefined) {
        if (Array.isArray(s.items)) {
          s.items.forEach((inner, i) => {
            if (i < value.length) {
              this.at(value[i], inner as Schema, `${path}/${i}`, `${schemaPath}/items/${i}`, into('items'));
            }
          });
        } else {
          value.forEach((one, i) => {
            this.at(one, s.items as Schema, `${path}/${i}`, `${schemaPath}/items`, into('items'));
          });
        }
      }
      if (s.uniqueItems === true) {
        const seen = new Set<string>();
        for (const one of value) {
          const key = JSON.stringify(sorted(one));
          if (seen.has(key)) {
            into('uniqueItems').push({
              path,
              keyword: 'uniqueItems',
              schemaPath: `${schemaPath}/uniqueItems`,
              message: `must not hold ${key} twice`,
            });
            break;
          }
          seen.add(key);
        }
      }
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const object = value as Record<string, unknown>;
      if (Array.isArray(s.required)) {
        for (const name of s.required as string[]) {
          if (!(name in object)) {
            into('required').push({
              path,
              keyword: 'required',
              schemaPath: `${schemaPath}/required`,
              message: `must have "${name}"`,
              member: name,
            });
          }
        }
      }
      /* as jsonschema walks them: the properties in the schema's order, each pattern over the members, then the rest */
      const properties = (s.properties ?? {}) as Record<string, Schema>;
      for (const [name, inner] of Object.entries(properties)) {
        if (name in object) {
          this.at(
            object[name],
            inner,
            `${path}/${escape(name)}`,
            `${schemaPath}/properties/${name}`,
            into('properties'),
          );
        }
      }
      const patterns = Object.entries((s.patternProperties ?? {}) as Record<string, Schema>);
      for (const [source, patterned] of patterns) {
        for (const [name, inner] of Object.entries(object)) {
          if (this.pattern(source).test(name)) {
            this.at(
              inner,
              patterned,
              `${path}/${escape(name)}`,
              `${schemaPath}/patternProperties/${source}`,
              into('patternProperties'),
            );
          }
        }
      }
      if (s.additionalProperties !== undefined && s.additionalProperties !== true) {
        for (const [name, inner] of Object.entries(object)) {
          if (name in properties || patterns.some(([source]) => this.pattern(source).test(name))) {
            continue;
          }
          if (s.additionalProperties === false) {
            into('additionalProperties').push({
              path,
              keyword: 'additionalProperties',
              schemaPath: `${schemaPath}/additionalProperties`,
              message: `must not have "${name}"`,
              member: name,
            });
          } else {
            this.at(
              inner,
              s.additionalProperties as Schema,
              `${path}/${escape(name)}`,
              `${schemaPath}/additionalProperties`,
              into('additionalProperties'),
            );
          }
        }
      }
    }
    if (Array.isArray(s.oneOf)) {
      const branches = s.oneOf.map((inner, i) => {
        const found: SchemaError[] = [];
        this.at(value, inner as Schema, path, `${schemaPath}/oneOf/${i}`, found);
        return found;
      });
      const passing = branches.filter(one => !one.length).length;
      if (passing !== 1) {
        into('oneOf').push({
          path,
          keyword: 'oneOf',
          schemaPath: `${schemaPath}/oneOf`,
          message: passing ? 'fits more than one of the shapes it may have' : 'fits none of the shapes it may have',
          branches,
          refs: s.oneOf.map(inner =>
            inner && typeof inner === 'object' ? ((inner as { $ref?: string }).$ref ?? undefined) : undefined,
          ),
        });
      }
    }
    if (s.not !== undefined) {
      const found: SchemaError[] = [];
      this.at(value, s.not as Schema, path, `${schemaPath}/not`, found);
      if (!found.length) {
        into('not').push({
          path,
          keyword: 'not',
          schemaPath: `${schemaPath}/not`,
          message: 'is a value it may not be',
        });
      }
    }
    for (const keyword of Object.keys(s)) {
      out.push(...(by.get(keyword) ?? []));
    }
  }
}
