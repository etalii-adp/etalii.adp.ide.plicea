/* The imports and exports from a module, as the checks and the packages read them (scripts/statements.mjs). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ofTypes, statementsIn } from '../../scripts/statements.mjs';

test('each import and export from a module is read, whatever lines it takes', () => {
  const text = [
    "import { a, b as c } from './one';",
    "import type { T } from './types';",
    'import {',
    '  d,',
    "} from './two'",
    'import "./run.css";',
    "export * from './three';",
    "export const four = './four';",
    "/* it's what a comment says */",
    "import five from '../five';",
    "const six = await import('./six');",
  ].join('\n');
  assert.deepEqual(
    statementsIn(text).map(one => [one.word, one.takes, one.module, ofTypes(one)]),
    [
      ['import', '{ a, b as c }', './one', false],
      ['import', 'type { T }', './types', true],
      ['import', '{\n  d,\n}', './two', false],
      ['import', '', './run.css', false],
      ['export', '*', './three', false],
      ['import', 'five', '../five', false],
    ],
  );
  assert.equal(text.slice(statementsIn(text)[1]?.index).startsWith('import type'), true);
});

test('a long text without an end to its statements is read at once', () => {
  const started = performance.now();
  assert.deepEqual(statementsIn('import a\n'.repeat(50_000)), []);
  assert.ok(performance.now() - started < 1000);
});
