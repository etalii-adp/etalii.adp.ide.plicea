/* What a person is told of a folder's types, where that is other than what the compiler says (etalii.adp spec 124, FR-005,
   FR-009 to FR-011): packages that are not installed, files that are no code, and a tsconfig.json of any kind. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkTypeScript } from '../check';
import { checkedAt, placed } from './sets';

const OPTIONS = '"strict": true, "module": "ESNext", "moduleResolution": "Bundler", "jsx": "react-jsx", "types": []';
const CONFIG = `{ "compilerOptions": { ${OPTIONS} } }`;

async function told(files: Record<string, string>, links?: Record<string, string>, folder = '') {
  const root = await placed(files, links);
  const checked = await checkTypeScript(checkedAt(folder ? `${root}/${folder}` : root).checked);
  const said = checked.findings.map(one => `${one.path}${one.line ? `:${one.line}` : ''} ${one.code ?? one.severity}`);
  return { ...checked, said };
}

test('packages that are not installed are one warning, and nothing that follows from them is said', async () => {
  const { said, missing, findings, errors, warnings } = await told({
    'tsconfig.json': CONFIG,
    'view.tsx': `import { Panel, type Point } from '@atlas/design-system/panels';
import { scale } from 'd3-scale';
import '@atlas/design-system/panels.css';
import { readFileSync } from 'node:fs';
import { act } from './act';
export class Side extends Panel {
  width() { return this.props.width; }
}
export const drawn = <Panel at={scale(1)} onMove={(point) => act(point)} />;
export const rows = [1].map(({ a }) => a);
export const near = (point: Point) => point.x;
export const mine: string = 1;
export const file = readFileSync('a');
`,
    'act.ts': 'export function act(value: unknown, other) { return [value, other]; }\n',
  });
  assert.deepEqual(missing, ['@atlas/design-system', '@types/node', 'd3-scale']);
  /* its own faults are said still: an argument that lacks, a member of a number, a wrong type, and an untyped
     parameter in a file that uses none of the packages */
  assert.deepEqual(said, [
    ' warning',
    'act.ts:1 TS7006',
    'view.tsx:9 TS2554',
    'view.tsx:10 TS2339',
    'view.tsx:12 TS2322',
  ]);
  assert.match(findings[0]?.message ?? '', /@atlas\/design-system, @types\/node, d3-scale/);
  assert.deepEqual([errors, warnings], [4, 1]);
});

test('an import of a file that is there and is no code is no fault, and one that is not there is', async () => {
  const { said, missing } = await told({
    'tsconfig.json': CONFIG,
    'view.ts': `import './view.css';
import picture from './picture.svg?url';
import styles from './view.module.css';
import gone from './gone.png';
import './gone.css';
import code from './gone';
import 'installed/style.css';
import 'installed/gone.css';
export { picture, styles, gone, code };
`,
    'view.css': '',
    'view.module.css': '',
    'picture.svg': '',
    'node_modules/installed/package.json': '{ "name": "installed" }',
    'node_modules/installed/style.css': '',
  });
  assert.deepEqual(missing, []);
  assert.deepEqual(said, ['view.ts:4 TS2307', 'view.ts:5 TS2882', 'view.ts:6 TS2307', 'view.ts:8 TS2882']);
});

test('the types of React are there without an installation, and the installed ones win', async () => {
  const view = `import { useState } from 'react';
export function View() {
  const [count] = useState(1);
  return <button title={count}>{count}</button>;
}
`;
  const without = await told({ 'view.tsx': view });
  assert.deepEqual([without.missing, without.said], [[], ['view.tsx:4 TS2322']]);
  const installed = await told({
    'view.tsx': view,
    'node_modules/@types/react/package.json': '{ "name": "@types/react", "types": "index.d.ts" }',
    'node_modules/@types/react/index.d.ts': 'export function useState(start: string): [string];\n',
    'node_modules/@types/react/jsx-runtime.d.ts':
      'export namespace JSX { interface IntrinsicElements { button: { title?: string; children?: unknown } } }\n',
  });
  assert.deepEqual(installed.said, ['view.tsx:3 TS2345']);
});

test('a folder with no tsconfig.json is checked as a component for the browser', async () => {
  const { said } = await told({
    'a.ts': 'export const a = (value) => document.querySelector("p").title + structuredClone(value);\n',
    'nested/b.ts': 'export const b: string = [1].at(0);\n',
  });
  assert.deepEqual(said.sort(), ['a.ts:1 TS2531', 'a.ts:1 TS7006', 'nested/b.ts:1 TS2322']);
});

test('a folder without a file of TypeScript is not checked', async () => {
  assert.equal((await told({ 'tsconfig.json': '{ wrong', 'readme.md': '' })).checked, false);
});

test('a tsconfig.json that cannot be read is said, with its place', async () => {
  const { said } = await told({
    'tsconfig.json': '{\n  "compilerOptions": {\n    "strict" true\n  }\n}\n',
    'a.ts': '',
  });
  assert.ok(said.includes('tsconfig.json:3 TS1005'), said.join());
});

test('a tsconfig.json may extend one of its project, one of a package, and one that is not there', async () => {
  const files = { 'packages/a/a.ts': 'export const a = (value) => value;\n' };
  const strict = '{ "compilerOptions": { "strict": true, "types": [] } }';
  const above = await told(
    { ...files, 'base.json': strict, 'packages/a/tsconfig.json': '{ "extends": "../../base.json" }' },
    {},
    'packages/a',
  );
  assert.deepEqual(above.said, ['a.ts:1 TS7006']);
  const packaged = await told({
    'a.ts': 'export const a = (value) => value;\n',
    'tsconfig.json': '{ "extends": "@tsconfig/strict/tsconfig.json" }',
    'node_modules/@tsconfig/strict/tsconfig.json': strict,
  });
  assert.deepEqual(packaged.said, ['a.ts:1 TS7006']);
  const gone = await told({ 'a.ts': 'export {};\n', 'tsconfig.json': '{ "extends": "./gone.json" }' });
  assert.equal(gone.said.length, 1);
  assert.match(gone.findings[0]?.message ?? '', /gone\.json/);
  const lacking = await told({
    'a.ts': 'export {};\n',
    'tsconfig.json': '{ "extends": "@tsconfig/strict/tsconfig.json" }',
  });
  assert.deepEqual([lacking.missing, lacking.said], [['@tsconfig/strict'], [' warning']]);
});

test('the configurations a tsconfig.json refers to are checked, each with its own options', async () => {
  const { said } = await told({
    'tsconfig.json': '{ "files": [], "references": [{ "path": "./tsconfig.app.json" }, { "path": "./tools" }] }',
    'tsconfig.app.json': `{ "compilerOptions": { ${OPTIONS}, "composite": true }, "include": ["src"] }`,
    'src/a.ts': 'export const a = (value) => value;\n',
    'tools/tsconfig.json': '{ "compilerOptions": { "strict": false, "types": [] } }',
    'tools/b.ts': 'export const b = (value) => value;\nexport const c: string = 1;\n',
  });
  assert.deepEqual(said, ['src/a.ts:1 TS7006', 'tools/b.ts:2 TS2322']);
  const gone = await told({
    'tsconfig.json': '{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }',
    'a.ts': '',
  });
  assert.equal(gone.findings[0]?.message, "File 'tsconfig.app.json' not found.");
});

test('what a tsconfig.json says of writing and of plugins changes nothing', async () => {
  const { said } = await told({
    'tsconfig.json': `{ "compilerOptions": { ${OPTIONS}, "incremental": true, "emitDeclarationOnly": true, "declaration": true,
      "outDir": "out", "plugins": [{ "name": "a-plugin" }] } }`,
    'a.ts': 'export const a = 1;\n',
  });
  assert.deepEqual(said, []);
});

test('types a tsconfig.json asks for that are not installed are one warning with what they declare', async () => {
  const { said, missing } = await told({
    'tsconfig.json': '{ "compilerOptions": { "types": ["node", "vite/client", "jest"] } }',
    'a.ts': 'export const a = [process.env.A, import.meta.env.B, describe("a")];\nexport const b: string = 1;\n',
  });
  assert.deepEqual(missing, ['@types/jest', '@types/node', 'vite']);
  assert.deepEqual(said, [' warning', 'a.ts:2 TS2322']);
});
