/* Holding an .adp to the settings schema of its kind by reading the schema (src/core/service/workspace/checks/json-schema.ts):
   it finds what Ajv finds, which makes a function of a schema and so cannot run in a page, in every kind's .adp of the
   examples and in those made wrong in every way; it knows every keyword the schemas of the tools use; and it is done
   where the service runs in a page's worker as well. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';
import { readSettings } from '../../src/core/disk/write-settings';
import { allTools } from '../../src/core/loader/set';
import { Schemas } from '../../src/core/service/workspace/checks/json-schema';
import { settingsFindings } from '../../src/core/service/workspace/checks/settings-checks';

type Plain = Record<string, unknown>;
const schemas = allTools().flatMap(set => set.settingsSchemas ?? []) as Array<{
  $id: string;
  properties?: { kind?: { const?: string } };
}>;

/* the .adp files of the examples, the longest of each kind: it says the most */
function longest(): Map<string, Plain> {
  const texts = new Map<string, { text: string; plain: Plain }>();
  for (const entry of readdirSync('examples', { recursive: true, withFileTypes: true })) {
    if (!entry.name.endsWith('.adp') || !entry.isFile()) {
      continue;
    }
    const text = readFileSync(join(entry.parentPath, entry.name), 'utf8');
    const read = readSettings(text);
    if (!('error' in read)) {
      const kind = read.settings.kind.replace(/@.*/, '');
      if (text.length > (texts.get(kind)?.text.length ?? 0)) {
        texts.set(kind, { text, plain: JSON.parse(JSON.stringify(read.plain)) as Plain });
      }
    }
  }
  return new Map([...texts].map(([kind, { plain }]) => [kind, plain]));
}
/* a value made wrong: at each place in turn another value, a key more and each key less; of a long list the first two */
function* wrong(value: unknown): Generator<unknown> {
  yield* [null, -1, 1.5, '', 'a/b', true, [], {}, ['a', 'a']];
  if (Array.isArray(value)) {
    for (const index of value.slice(0, 2).keys()) {
      for (const one of wrong(value[index])) {
        yield value.with(index, one);
      }
    }
  } else if (value && typeof value === 'object') {
    yield { ...value, 'one/more': 1 };
    for (const [key, held] of Object.entries(value)) {
      const { [key]: _, ...rest } = value as Plain;
      yield rest;
      for (const one of wrong(held)) {
        yield { ...value, [key]: one };
      }
    }
  }
}

test('where the service runs in a worker of a page, an .adp is held to its schema too', () => {
  const scope = globalThis as { importScripts?: unknown };
  scope.importScripts = () => undefined;
  try {
    const kind = 'adp/structure-solution@0.0.1';
    const found = settingsFindings(kind, { id: 'a', name: 'A', kind, accepts: ['nonsense'] });
    assert.equal(found.length, 1);
    assert.match(found[0] ?? '', /^accepts\[0\] must match pattern/);
  } finally {
    delete scope.importScripts;
  }
});

test('it finds what Ajv finds in the settings of every kind, as they are and made wrong', () => {
  const ajv = new Ajv2020({ allErrors: true, strict: false, logger: false });
  const own = new Schemas();
  const byKind = new Map<string, string>();
  for (const schema of schemas) {
    if (!own.has(schema.$id)) {
      ajv.addSchema(schema);
      own.add(schema.$id, schema);
      byKind.set(schema.properties?.kind?.const?.replace(/@.*/, '') ?? '', schema.$id);
    }
  }
  /* each error once, as it is told */
  const told = (errors: ReadonlyArray<{ keyword: string; message?: string | undefined }>, at: (one: never) => string) =>
    [...new Set(errors.map(one => `${at(one as never)} ${one.keyword}: ${one.message}`))]
      .filter(one => !/ (if|uniqueItems|propertyNames): /.test(one))
      .sort();
  let [kinds, compared, faulty] = [0, 0, 0];
  const written = longest();
  for (const [kind, id] of byKind) {
    const check = ajv.getSchema(id);
    if (!kind || !check) {
      continue;
    }
    const plain = written.get(kind) ?? { id: 'a'.repeat(25), name: 'A', kind: `${kind}@0.0.1` };
    kinds++;
    for (const value of [plain, ...wrong(plain)]) {
      compared++;
      const passes: boolean = check(value) as boolean;
      const byAjv = told((check.errors ?? []) as [], (one: { instancePath: string }) => one.instancePath);
      const byOwn = own.errors(id, value);
      assert.equal(!byOwn.length, passes, `${kind}: ${JSON.stringify(value)}\n${byAjv.join('\n')}`);
      assert.deepEqual(
        told(byOwn, (one: { at: string }) => one.at),
        byAjv,
        `${kind}: ${JSON.stringify(value)}`,
      );
      faulty += passes ? 0 : 1;
    }
  }
  assert.ok(kinds > 100 && faulty > 3000, `${kinds} kinds, ${compared} values, ${faulty} of them wrong`);
});

test('it holds a value to each keyword of JSON Schema it knows as Ajv does', () => {
  const cases: Array<[object, unknown[]]> = [
    [{ exclusiveMinimum: 0, exclusiveMaximum: 5, multipleOf: 2 }, [0, 2, 3, 5, 'x']],
    [{ minLength: 2, maxLength: 3 }, ['a', 'ab', 'abcd', '😀😀']],
    [
      { minItems: 1, maxItems: 2, prefixItems: [{ type: 'string' }], items: { type: 'number' } },
      [[], ['a', 1], [1, 'a', 2]],
    ],
    [
      { uniqueItems: true },
      [
        [1, 2],
        [1, 1],
      ],
    ],
    [{ contains: { const: 1 } }, [[1, 2], [2], []]],
    [{ minProperties: 1, maxProperties: 1 }, [{}, { a: 1 }, { a: 1, b: 2 }]],
    [{ patternProperties: { '^x': { type: 'string' } }, additionalProperties: false }, [{ x: 'a' }, { x: 1, y: 1 }]],
    [{ properties: { a: true }, additionalProperties: { type: 'string' } }, [{ a: 1, b: 'b' }, { b: 1 }]],
    [{ propertyNames: { maxLength: 1 } }, [{ a: 1 }, { ab: 1 }]],
    [{ dependentRequired: { a: ['b'] } }, [{ a: 1 }, { a: 1, b: 1 }, {}]],
    [{ dependentSchemas: { a: { required: ['b'] } } }, [{ a: 1 }, { b: 1 }]],
    [{ not: { type: 'string' } }, ['a', 1]],
    [{ if: { type: 'string' }, then: { const: 'a' }, else: { const: 1 } }, ['a', 'b', 1, 2]],
    [{ anyOf: [{ type: 'string' }, { const: 1 }] }, ['a', 1, 2]],
    [{ oneOf: [{ type: 'number' }, { const: 1 }] }, [1, 2, 'a']],
    [
      {
        anyOf: [{ properties: { a: true }, required: ['a'] }, { properties: { b: true } }],
        unevaluatedProperties: false,
      },
      [{ a: 1 }, { b: 1 }, { a: 1, b: 1, c: 1 }],
    ],
    [{ $ref: '#/$defs/a~1b', $defs: { 'a/b': { type: ['string', 'null'] } } }, ['a', null, 1]],
    [{ properties: { a: false } }, [{ a: 1 }, {}]],
  ];
  for (const [index, [schema, values]] of cases.entries()) {
    const $id = `https://example.test/${index}`;
    const own = new Schemas();
    own.add($id, schema);
    const check = new Ajv2020({ allErrors: true, strict: false }).compile({ $id, ...schema });
    for (const value of values) {
      assert.equal(!own.errors($id, value).length, check(value), JSON.stringify([schema, value]));
    }
  }
});

test('it knows every keyword the settings schemas of the tools use', () => {
  /* the code without its comments, which name keywords too */
  const text = ['json-schema.ts', 'json-schema-keywords.ts']
    .map(name => readFileSync(`src/core/service/workspace/checks/${name}`, 'utf8').replace(/\/\*.*?\*\//gs, ''))
    .join('\n');
  const words = new Set(text.match(/[$\w]+/g));
  const SAYS = ['$id', '$schema', '$defs', '$comment', 'title', 'description', 'examples', 'default', 'deprecated'];
  /* what holds schemas by names of its own, and what holds values that are none */
  const named = ['properties', 'patternProperties', '$defs', 'dependentSchemas'];
  const values = ['const', 'enum', 'examples', 'default', 'required', 'dependentRequired', 'type'];
  const used = new Set<string>();
  const walk = (schema: unknown): void => {
    if (Array.isArray(schema)) {
      schema.forEach(walk);
    } else if (schema && typeof schema === 'object') {
      for (const [key, value] of Object.entries(schema)) {
        used.add(key);
        if (named.includes(key)) {
          Object.values(value as object).forEach(walk);
        } else if (!values.includes(key)) {
          walk(value);
        }
      }
    }
  };
  walk(schemas);
  assert.deepEqual(
    [...used].filter(key => !SAYS.includes(key) && !words.has(key)),
    [],
  );
});

test('a schema is read once, however many items of a list are held to it', () => {
  let read = 0;
  const item = {
    get type() {
      read++;
      return 'object';
    },
    properties: { name: { type: 'string' } },
  };
  const made = new Schemas();
  made.add('https://example.test/list', { type: 'array', items: { $ref: '#/$defs/item' }, $defs: { item } });
  const names = Array.from({ length: 1000 }, (_, at) => ({ name: at === 700 ? 7 : 'a' }));
  assert.deepEqual(
    made.errors('https://example.test/list', names).map(({ at, keyword }) => [at, keyword]),
    [['/700/name', 'type']],
  );
  assert.ok(read < 5, `the schema of the items was read ${read} times`);
});

test('an .adp of ten thousand items that are all wrong says so soon', () => {
  const children = Array.from({ length: 10_000 }, () => ({ file: 3 }));
  const kind = 'adp/structure-group@0.0.1';
  const started = performance.now();
  const found = settingsFindings(kind, { name: 'Large', kind, children });
  /* each finding was held against each other one, which took eleven seconds */
  assert.ok(performance.now() - started < 3000, `it took ${Math.round(performance.now() - started)} ms`);
  assert.equal(found.length, 21);
});
