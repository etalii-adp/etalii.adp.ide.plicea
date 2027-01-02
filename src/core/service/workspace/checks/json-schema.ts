/* Holds a value to a JSON Schema (2020-12) by reading the schema as it goes, and not by making a function of it, which
   the content security policy of a page forbids: so the service checks the same wherever it runs, in the program, in
   the online version and for a guest. A keyword it does not know says nothing; test/unit/json-schema.test.ts holds it
   to every schema of the tools, and to what Ajv says of the same values. */

import {
  type Fields,
  Held,
  type Schema,
  type SchemaError,
  type Step,
  fieldsIn,
  isFields,
  limited,
  named,
  needed,
  patterned,
  pointed,
  schemasIn,
  typed,
} from './json-schema-keywords';

/* a schema made ready: holds a value to it */
type Ready = (value: unknown, at: string) => Held;

/** The schemas a value may be held to, by their $id; one may refer to another. Each part of a schema is made ready the
    first time a value is held to it, as one function for each keyword it has, so a list of ten thousand is not ten
    thousand readings of the schema of its items. */
export class Schemas {
  private readonly byId = new Map<string, Fields>();
  private readonly made = new Map<Schema, Ready>();

  has(id: string): boolean {
    return this.byId.has(id);
  }
  add(id: string, schema: object): void {
    this.byId.set(id, schema as Fields);
  }
  /** What the schema of an $id does not allow in a value. Throws where the schema refers to what is not there. */
  errors(id: string, value: unknown): readonly SchemaError[] {
    return this.ready(this.led(id, id), id)(value, '').errors;
  }

  /* a schema of the one with the $id `base`, made ready once: it may hold itself, so its keywords are read when a value
     is first held to it */
  private ready(schema: Schema, base: string): Ready {
    const was = this.made.get(schema);
    if (was) {
      return was;
    }
    let steps: readonly Step[] | undefined;
    const ready: Ready = (value, at) => {
      steps ??= this.steps(schema, base);
      const held = new Held(value, at);
      for (const step of steps) {
        step(held);
      }
      return held;
    };
    this.made.set(schema, ready);
    return ready;
  }
  private steps(schema: Schema, base: string): readonly Step[] {
    if (typeof schema === 'boolean') {
      return schema
        ? []
        : [
            held => {
              held.says('false schema', 'boolean schema is false');
            },
          ];
    }
    return [
      ...this.referring(schema, base),
      ...typed(schema),
      ...named(schema),
      ...limited(schema),
      ...patterned(schema),
      ...this.listing(schema, base),
      ...this.combining(schema, base),
      ...this.deciding(schema, base),
      ...needed(schema),
      ...this.keying(schema, base),
    ];
  }

  /* the schema a reference leads to */
  private led(ref: string, base: string): Schema {
    const [id = '', place = ''] = new URL(ref, base).href.split('#');
    let led: unknown = this.byId.get(id);
    for (const part of decodeURIComponent(place).split('/').slice(1)) {
      led = fieldsIn(led)[part.replaceAll('~1', '/').replaceAll('~0', '~')];
    }
    if (led === undefined) {
      throw new Error(`The schema ${base} refers to ${ref}, which is not there.`);
    }
    return led as Schema;
  }
  /* what $ref leads to, which holds beside what stands with it */
  private referring({ $ref }: Fields, base: string): Step[] {
    if (typeof $ref !== 'string') {
      return [];
    }
    const [id = ''] = new URL($ref, base).href.split('#');
    const to = this.ready(this.led($ref, base), id);
    return [
      held => {
        held.takes(to(held.value, held.at));
      },
    ];
  }
  private listing(schema: Fields, base: string): Step[] {
    const first = schemasIn(schema.prefixItems).map(one => this.ready(one, base));
    const others = schema.items === undefined ? undefined : this.ready(schema.items as Schema, base);
    const some = schema.contains === undefined ? undefined : this.ready(schema.contains as Schema, base);
    const steps: Array<(held: Held, value: readonly unknown[]) => void> = [];
    if (first.length || others) {
      steps.push((held, value) => {
        for (const [index, one] of value.entries()) {
          const of = first[index] ?? others;
          if (of) {
            held.finds(of(one, `${held.at}/${index}`));
          }
        }
      });
    }
    if (schema.uniqueItems === true) {
      steps.push((held, value) => {
        if (new Set(value.map(one => JSON.stringify(one))).size < value.length) {
          held.says('uniqueItems', 'must NOT have duplicate items');
        }
      });
    }
    if (some && schema.minContains !== 0) {
      steps.push((held, value) => {
        if (!value.some(one => !some(one, held.at).errors.length)) {
          held.says('contains', 'must contain at least 1 valid item(s)');
        }
      });
    }
    return steps.map(step => held => {
      if (Array.isArray(held.value)) {
        step(held, held.value);
      }
    });
  }
  /* the schemas a schema is made of: of those a value may fit, only what it fits says which keys are known */
  private combining(schema: Fields, base: string): Step[] {
    const steps: Step[] = schemasIn(schema.allOf).map(one => {
      const ready = this.ready(one, base);
      return held => {
        held.takes(ready(held.value, held.at));
      };
    });
    for (const keyword of ['anyOf', 'oneOf'] as const) {
      const forms = schemasIn(schema[keyword]).map(one => this.ready(one, base));
      if (forms.length) {
        steps.push(held => {
          this.fitted(held, keyword, forms);
        });
      }
    }
    if (schema.not !== undefined) {
      const not = this.ready(schema.not as Schema, base);
      steps.push(held => {
        if (!not(held.value, held.at).errors.length) {
          held.says('not', 'must NOT be valid');
        }
      });
    }
    return steps;
  }
  private fitted(held: Held, keyword: 'anyOf' | 'oneOf', forms: readonly Ready[]): void {
    const tried = forms.map(form => form(held.value, held.at));
    const fits = tried.filter(one => !one.errors.length);
    for (const one of fits) {
      held.takes(one);
    }
    if (keyword === 'anyOf' ? !fits.length : fits.length !== 1) {
      for (const one of tried) {
        held.finds(one);
      }
      held.says(
        keyword,
        keyword === 'anyOf' ? 'must match a schema in anyOf' : 'must match exactly one schema in oneOf',
      );
    }
  }
  /* if, then and else */
  private deciding(schema: Fields, base: string): Step[] {
    if (schema.if === undefined) {
      return [];
    }
    const asked = this.ready(schema.if as Schema, base);
    const [then, otherwise] = [schema.then, schema.else].map(one =>
      one === undefined ? undefined : this.ready(one as Schema, base),
    );
    return [
      held => {
        const is = asked(held.value, held.at);
        const fits = !is.errors.length;
        if (fits) {
          held.takes(is);
        }
        const next = fits ? then : otherwise;
        if (next) {
          held.takes(next(held.value, held.at));
        }
      },
    ];
  }
  private keying(schema: Fields, base: string): Step[] {
    const readyOf = (fields: unknown): Array<[string, Ready]> =>
      Object.entries(fieldsIn(fields)).map(([name, one]) => [name, this.ready(one as Schema, base)]);
    const beside = readyOf(schema.dependentSchemas);
    const names = schema.propertyNames === undefined ? undefined : this.ready(schema.propertyNames as Schema, base);
    const own = new Map(readyOf(schema.properties));
    const matching = readyOf(schema.patternProperties).map(([text, of]) => ({ pattern: new RegExp(text, 'u'), of }));
    const additional = this.rest(schema, 'additionalProperties', base);
    const unevaluated = this.rest(schema, 'unevaluatedProperties', base);
    if (!beside.length && !names && !own.size && !matching.length && !additional && !unevaluated) {
      return [];
    }
    return [
      held => {
        const { value } = held;
        if (!isFields(value)) {
          return;
        }
        for (const [name, of] of beside) {
          if (Object.hasOwn(value, name)) {
            held.takes(of(value, held.at));
          }
        }
        const keys = Object.keys(value);
        for (const key of names ? keys : []) {
          const found = names?.(key, held.at);
          if (found?.errors.length) {
            held.finds(found);
            held.says('propertyNames', 'property name must be valid', { propertyName: key });
          }
        }
        /* the keys nothing beside the keyword says anything of, and then those nothing at all does */
        const others: string[] = [];
        for (const key of keys) {
          const mine = own.get(key);
          let said = !!mine;
          if (mine) {
            holds(held, value, key, mine);
          }
          for (const { pattern, of } of matching) {
            if (pattern.test(key)) {
              said = true;
              holds(held, value, key, of);
            }
          }
          if (!said) {
            others.push(key);
          }
        }
        for (const key of additional ? others : []) {
          additional?.(held, value, key);
        }
        for (const key of unevaluated ? keys.filter(one => !held.knows(one)) : []) {
          unevaluated?.(held, value, key);
        }
      },
    ];
  }
  /* what is done with a key that is left over */
  private rest(
    schema: Fields,
    keyword: 'additionalProperties' | 'unevaluatedProperties',
    base: string,
  ): ((held: Held, value: Fields, key: string) => void) | undefined {
    const of = schema[keyword];
    if (of === undefined) {
      return undefined;
    }
    if (of !== false) {
      const ready = this.ready(of as Schema, base);
      return (held, value, key) => {
        holds(held, value, key, ready);
      };
    }
    const [what, param] =
      keyword === 'additionalProperties'
        ? ['additional', 'additionalProperty']
        : ['unevaluated', 'unevaluatedProperty'];
    return (held, _value, key) => {
      held.says(keyword, `must NOT have ${what} properties`, { [param]: key });
    };
  }
}

/* holds what is at a key of a value to a schema, and knows the key from then on */
function holds(held: Held, value: Fields, key: string, of: Ready): void {
  held.know(key);
  held.finds(of(value[key], `${held.at}/${pointed(key)}`));
}
