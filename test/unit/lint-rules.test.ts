/* The lint rules of our own (scripts/lint-rules.mjs), as `npm run lint` runs them: each refuses what it is for, and
   leaves the way that is written instead. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

/* the rules that refuse a line of code, with the settings of the program or of its scripts */
function refusedBy(config: string, lines: readonly string[]): string[][] {
  const at = mkdtempSync(join(tmpdir(), 'plicea-lint-'));
  try {
    const file = join(at, 'code.ts');
    writeFileSync(file, lines.join('\n') + '\n');
    let said: string;
    try {
      const oxlint = resolve('node_modules/oxlint/bin/oxlint');
      said = execFileSync(process.execPath, [oxlint, '--quiet', '--format=json', '-c', resolve(config), file], {
        encoding: 'utf8',
      });
    } catch (error) {
      said = (error as { stdout: string }).stdout;
    }
    const { diagnostics } = JSON.parse(said) as {
      diagnostics: Array<{ code: string; labels: Array<{ span: { line: number } }> }>;
    };
    return lines.map((_, i) => diagnostics.filter(one => one.labels[0]?.span.line === i + 1).map(one => one.code));
  } finally {
    rmSync(at, { recursive: true, force: true });
  }
}

const REFUSED = [
  ['export const a = (t: string) => t.replace(/\\s+$/, "");', 'plicea(linear-regex)'],
  ['export const b = /^\\s*(\\d+)\\s*(px)?\\s*$/;', 'plicea(linear-regex)'],
  ['export const c = /^(a+)+$/;', 'plicea(linear-regex)'],
  ['export const d = new RegExp("[^:]*$", "i");', 'plicea(linear-regex)'],
  ['export const n = /(^|\\/)dist\\/|\\.d\\.ts$/i;', 'plicea(clear-anchors)'],
  ['export const o = /^a|b|c/;', 'plicea(clear-anchors)'],
  ['export const p = new RegExp("a|b|c$");', 'plicea(clear-anchors)'],
  ['export const e = (l: number[]) => l.reduce((x, y) => x + y);', 'plicea(reduce-initial-value)'],
  ['export const f = (at = { x: 0, y: 0 }) => at;', 'unicorn(no-object-as-default-parameter)'],
] as const;
const LEFT = [
  'export const g = (t: string) => t.trimEnd();',
  'export const h = /(?<!\\n)\\n+$/;',
  'export const i = /^\\s*(\\d+)\\s*(?:(px)\\s*)?$/;',
  'export const q = /(^|\\/)dist\\/|(?:\\.d\\.ts$)/i;',
  'export const r = /^(?:a|b|c)$/;',
  'export const s = /^a|b$/g;',
  'export const u = /^a|^b|c/;',
  'export const j = (s: string) => new RegExp(s);',
  'export const k = (l: number[]) => l.reduce((x, y) => x + y, 0);',
  'const ORIGIN = { x: 0, y: 0 };',
  'export const m = (at = ORIGIN) => at;',
];

for (const config of ['.oxlintrc.json', 'scripts/.oxlintrc.json']) {
  test(`${config} refuses what SonarQube finds, and leaves what is written instead`, () => {
    const lines = [...REFUSED.map(([line]) => line), ...LEFT];
    assert.deepEqual(refusedBy(config, lines), [...REFUSED.map(([, rule]) => [rule]), ...LEFT.map(() => [])]);
  });
}

/* ADP-DOC-001: an exported function or class says above itself what it is for; the second signature of an overloaded
   function shares the comment of the first */
const UNSAID = [
  'export function said(): void {}',
  '/* What it is for. */',
  'export function told(): void {}',
  'export class Unsaid {}',
  '/* What it is for. */',
  'export class Told {}',
  '/* What it is for. */',
  'export function both(given: string): string;',
  'export function both(given: unknown): unknown {',
  '  return given;',
  '}',
  'export default function () {}',
];
const SAID_BY = [
  ['plicea(documented-exports)'],
  [],
  [],
  ['plicea(documented-exports)'],
  [],
  [],
  [],
  [],
  [],
  [],
  [],
  [],
];
SAID_BY[11] = ['plicea(documented-exports)'];

for (const config of ['.oxlintrc.json', 'scripts/.oxlintrc.json']) {
  /* the other rules of the configuration are left out: the lines are empty on purpose */
  test(`${config} refuses an exported function or class that does not say what it is for`, () => {
    const ours = refusedBy(config, UNSAID).map(codes => codes.filter(code => code === 'plicea(documented-exports)'));
    assert.deepEqual(ours, SAID_BY);
  });
}
