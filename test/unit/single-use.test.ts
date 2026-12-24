/* What the shared code offers that only one tool uses (scripts/checks-single.mjs): it is refused, unless it is listed
   with its reason. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-expect-error the checks are a script of the build, without types of their own
import { singleUsesIn, usedByOneTool } from '../../scripts/checks-single.mjs';

const single = (texts: Record<string, string>): Array<[string, string]> => [
  ...(usedByOneTool(texts) as Map<string, string>),
];
const PARTS = 'src/core/client/common/tool/parts.ts';
const KIT = 'src/core/client/common/tool/kit.ts';
const ONE = 'src/tools/adp-users/one/client/view.ts';
const TWO = 'src/tools/external/github/two/client/view.ts';
const TO_CORE = '../../../../core/client/common/tool';

test('what one tool alone uses is found, and what two use, the shared code uses or nobody uses is not', () => {
  const texts = {
    [PARTS]: [
      'export const mine = 1;',
      'export const both = 2;',
      'export const own = 3;',
      'export const unused = 4;',
    ].join('\n'),
    [ONE]: `import { mine, both, own } from '${TO_CORE}/parts';\n`,
    [TWO]: `import { both } from '../${TO_CORE}/parts';\n`,
    'src/core/client/common/ide/page.ts': "import { own } from '../tool/parts';\n",
  };
  assert.deepEqual(single(texts), [[`${PARTS}#mine`, 'adp-users/one']]);
});

test('a tool that reaches it through a module that hands it on is its user, under another name and with a star too', () => {
  const parts = 'export const mine = 1;\nexport function other(): void {}\n';
  const tool = `import {\n  type Shown,\n  named,\n} from '${TO_CORE}/kit';\n`;
  assert.deepEqual(
    single({ [PARTS]: parts, [KIT]: "export { mine as named, other } from './parts';\n", [ONE]: tool }),
    [[`${PARTS}#mine`, 'adp-users/one']],
  );
  assert.deepEqual(
    single({ [PARTS]: parts, [KIT]: "export * from './parts';\n", [ONE]: `import { mine } from '${TO_CORE}/kit';\n` }),
    [[`${PARTS}#mine`, 'adp-users/one']],
  );
});

test('a use within the module counts for whoever uses what it is in', () => {
  const parts = [
    'export const helper = (n: number): number => n;',
    'export const mine = (): number => helper(1);',
    'export interface Held {',
    '  n: number;',
    '}',
    'export interface Contract {',
    '  held: Held;',
    '}',
  ].join('\n');
  const texts = {
    [PARTS]: parts,
    [ONE]: `import { mine, type Held, type Contract } from '${TO_CORE}/parts';\n`,
    [TWO]: `import type { Contract } from '../${TO_CORE}/parts';\n`,
  };
  assert.deepEqual(single(texts), [
    [`${PARTS}#helper`, 'adp-users/one'],
    [`${PARTS}#mine`, 'adp-users/one'],
  ]);
  /* what runs as the module is loaded is the shared code's own use */
  assert.deepEqual(single({ ...texts, [PARTS]: `${parts}\nhelper(2);\nmine();` }), []);
});

test('a module that is taken whole or loaded later counts as a use of all it has', () => {
  const texts = { [PARTS]: 'export const mine = 1;\n', [ONE]: `import { mine } from '${TO_CORE}/parts';\n` };
  const page = 'src/core/client/common/ide/page.ts';
  assert.deepEqual(single({ ...texts, [page]: "import * as parts from '../tool/parts';\n" }), []);
  assert.deepEqual(single({ ...texts, [page]: "const later = () => import('../tool/parts');\n" }), []);
});

test('it is refused unless it is listed for that tool, and a line that no longer holds is said', () => {
  const texts = { [PARTS]: 'export const mine = 1;\n', [ONE]: `import { mine } from '${TO_CORE}/parts';\n` };
  const refused = (allowed: object): string[] => singleUsesIn(texts, allowed) as string[];
  const refusal = `${PARTS}: only the tool src/tools/adp-users/one uses mine; it belongs in the folder of that tool, or in checks.single.json with the reason it is shared`;
  assert.deepEqual(refused({}), [refusal]);
  assert.deepEqual(refused({ a: { tool: 'adp-users/one', reason: 'x', exports: [`${PARTS}#mine`] } }), []);
  assert.deepEqual(
    refused({ a: { tool: 'adp-users/one', reason: 'x', exports: [`${PARTS}#mine`, `${PARTS}#gone`] } }),
    [`checks.single.json: ${PARTS}#gone is no longer used by adp-users/one alone; take it off the list`],
  );
  assert.equal(refused({ a: { tool: 'adp-users/other', reason: 'x', exports: [`${PARTS}#mine`] } }).length, 2);
});
