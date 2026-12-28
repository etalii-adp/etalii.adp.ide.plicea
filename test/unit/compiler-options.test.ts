import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';

/* the options of the compiler that ADP-CONFIG-002 and ADP-CONFIG-003 ask for (docs/lint-rules.md) */
const STRICT = [
  'strict',
  'exactOptionalPropertyTypes',
  'noUncheckedIndexedAccess',
  'verbatimModuleSyntax',
  'erasableSyntaxOnly',
];
interface Config {
  readonly extends?: string;
  readonly compilerOptions?: Readonly<Record<string, unknown>>;
}
const read = (path: string): Config => JSON.parse(readFileSync(path, 'utf8')) as Config;
const configs = ['src', 'scripts', 'test'].flatMap(folder =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter(path => /(^|[\\/])tsconfig\.json$/.test(path) && !/(^|[\\/])(node_modules|out)[\\/]/.test(path))
    .map(path => join(folder, path)),
);

test('the compiler checks with the strict options, and every other tsconfig.json goes by the one that sets them, or by one that does', () => {
  const options = read('tsconfig.json').compilerOptions ?? {};
  assert.deepEqual(
    STRICT.filter(name => options[name] !== true),
    [],
  );
  assert.ok(configs.includes(join('test', 'tsconfig.json')), 'no tsconfig.json is found below the root');
  for (const path of configs) {
    const config = read(path);
    const from = normalize(join(dirname(path), config.extends ?? ''));
    assert.ok(['tsconfig.json', ...configs].includes(from), `${path} does not go by the tsconfig.json of the root`);
    assert.deepEqual(
      STRICT.filter(name => name in (config.compilerOptions ?? {})),
      [],
      `${path} sets an option of its own`,
    );
  }
});
