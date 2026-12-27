/* The lint rules of our own (scripts/lint-rules.mjs), as `npm run lint` runs them: each refuses what it is for, and
   leaves the way that is written instead. */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

/* the rules that refuse a line of code, with the settings of the program or of its scripts */
function refusedBy(config: string, lines: readonly string[], name = 'code.ts'): string[][] {
  const at = mkdtempSync(join(tmpdir(), 'plicea-lint-'));
  try {
    const file = join(at, name);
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
  ['export const NET = "10.0.0.0/8";', 'plicea(no-fixed-address)'],
  ['export const LINK = "fe80::1";', 'plicea(no-fixed-address)'],
  ['export const v = (t: string) => t.replace(/^0(\\d)$/, "$10");', 'plicea(replaced-groups)'],
  ['export const w = (t: string) => t.replace(/^0(?<rest>\\d)$/, "$<last>");', 'plicea(replaced-groups)'],
  ['const both = (x: number, y: number) => x + y;', undefined],
  ['export const x = (l: number[]) => l.reduce(both, 0);', 'plicea(callback-takes-its-own)'],
  ['export const y = (l: number[]) => l.map(both);', 'plicea(callback-takes-its-own)'],
  ['export const z = { then: 1 };', 'unicorn(no-thenable)'],
  ['export const aa = Number(1) || NaN;', 'unicorn(prefer-number-properties)'],
  ['export const ab = (t: string) => parseInt(t, 10);', 'unicorn(prefer-number-properties)'],
  [
    'export const ac = { setState: (_: object) => 0, state: 1, on() { this.setState({ at: this.state }); } };',
    'plicea(state-from-callback)',
  ],
  ['export interface IShape { x: number }', 'plicea(type-names)'],
  ['export type SideType = "left" | "right";', 'plicea(type-names)'],
  ['export const aj = { x: 1 } as { x: number; y: number };', 'typescript(consistent-type-assertions)'],
  ['export const ag = (o: Record<string, number>, k: string) => delete o[k];', 'typescript(no-dynamic-delete)'],
  ['export type Told = string | void;', 'typescript(no-invalid-void-type)'],
  ['export const ak = (l: number[]) => { for (const x of l) { return x; } };', 'eslint(no-unreachable-loop)'],
  ['export const al = (fs: { chmod: (p: string, m: number) => 0 }) => fs.chmod("a", 0o755);', 'plicea(owners-mode)'],
  ['export const am = "http://tiles.plicea.net/a";', 'plicea(no-plain-http)'],
  ['export const an = new URL("/a", "http://x");', 'plicea(no-plain-http)'],
  ['export const ao = (l: number) => { for (let i = 0; i < l; i++) { i = i * 2; } };', 'plicea(steady-counter)'],
  ['export const ap = { sessionToken: Math.random() };', 'plicea(no-guessed-secret)'],
  ['export const aq = (n: number) => n === 0.1 || n === 0.5;', 'plicea(no-equal-fraction)'],
  ['export const ar = (n: number) => n !== -1.3;', 'plicea(no-equal-fraction)'],
  ['export const as = /\\u001b(?:\\[|[()])/;', 'plicea(no-hidden-character)'],
  ['export const at = /a\\x07/;', 'plicea(no-hidden-character)'],
  ['import { execFileSync as run } from "node:child_process";', undefined],
  ['export const au = () => run("git", ["status"]);', 'plicea(whole-program-path)'],
] as const;
const LEFT = [
  'export interface Id { type: string }',
  'export type IOKind = "in" | "out";',
  'export const ah = { x: 1 } as const;',
  'export const ai: { x: number } = { x: 1 };',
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
  'export const HERE = ["127.0.0.1", "::1", "0.0.0.0", "1.2.3", "10.0.0.0/8 fe80::/10"];',
  'export const SAMPLE = "1.1.1.1"; // NOSONAR -- an example in a field',
  'export const ad = (t: string) => t.replace(/^(\\d)(\\d)$/, "$2$1$&$$9");',
  'export const ae = (t: string) => t.replace(/^0(?<rest>\\d)$/, "$<rest>0");',
  'const one = (x: number) => x + 1;',
  'export const af = (l: number[]) => l.map(one).map(x => both(x, 1));',
  'export const av = (fs: { chmod: (p: string, m: number) => 0 }) => fs.chmod("a", 0o700);',
  'export const aw = ["http://www.w3.org/2000/svg", "http://localhost:1/", "http://example.org/a", "http://"];',
  'export const ax = "http://tiles.plicea.net/a"; // NOSONAR -- a name, which is never opened',
  'export const ay = (l: number) => { for (let i = 0; i < l; i++) { i += 2; } };',
  'export const az = (n: number) => n === 0.5 || n === 1.0 || n < 0.1;',
  'export const ba = /\\u001b\\[[0-9;]*m|[\\0-\\x1f\\x7f]|\\t/g;',
  'export const bb = () => run("/usr/bin/git", ["status"]);',
  'export const bc = (t: string) => /a/.exec(t);',
];

/* a label names its field with htmlFor or holds it, and only what is worked with takes the focus: both of the pages */
test('.oxlintrc.json refuses a label without a field, and the focus on what is only read', () => {
  const lines = [
    'const Tick = () => <input type="checkbox" />;',
    'export const a = <label for="name">Name</label>;',
    'export const b = <div role="log" tabIndex={0} />;',
    'export const c = <label htmlFor="name">Name</label>;',
    'export const d = <label><Tick />Name</label>;',
    'export const e = <div role={REGION} tabIndex={0} />;',
  ];
  assert.deepEqual(refusedBy('.oxlintrc.json', lines, 'code.tsx'), [
    [],
    ['jsx-a11y(label-has-associated-control)'],
    ['jsx-a11y(no-noninteractive-tabindex)'],
    [],
    [],
    [],
  ]);
});

/* the tests of a file are seen in it: a function elsewhere that makes them all may as well make none */
test('test/.oxlintrc.json refuses a test file without a test of its own', () => {
  const refused = [['plicea(holds-tests)']];
  assert.deepEqual(refusedBy('test/.oxlintrc.json', ['provesFormat({});'], 'code.test.ts'), refused);
  assert.deepEqual(refusedBy('test/.oxlintrc.json', ['test("a", () => {});'], 'code.test.ts'), [[]]);
  assert.deepEqual(refusedBy('test/.oxlintrc.json', ['provesFormat({});'], 'proves.ts'), [[]]);
});

const UNTYPED = 'typescript(explicit-module-boundary-types)';

for (const config of ['.oxlintrc.json', 'scripts/.oxlintrc.json']) {
  test(`${config} refuses what SonarQube finds, and leaves what is written instead`, () => {
    const lines = [...REFUSED.map(([line]) => line), ...LEFT];
    /* the lines leave out what they return, to say one thing each */
    const said = refusedBy(config, lines).map(codes => codes.filter(code => code !== UNTYPED));
    assert.deepEqual(said, [...REFUSED.map(([, rule]) => (rule ? [rule] : [])), ...LEFT.map(() => [])]);
  });
}

/* ADP-TYPE-002: an exported function says what it returns */
for (const config of ['.oxlintrc.json', 'test/.oxlintrc.json']) {
  test(`${config} refuses an exported function that does not say what it returns`, () => {
    const lines = [
      'export const twice = (x: number) => 2 * x;',
      'export const half = (x: number): number => x / 2;',
      'const third = (x: number) => x / 3;',
      'export const sixth = (x: number): number => half(third(x));',
    ];
    assert.deepEqual(refusedBy(config, lines), [[UNTYPED], [], [], []]);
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

/* Sonar's S3403, in JavaScript: the compiler refuses such a comparison in TypeScript, and scripts/conditions.mjs here */
test('scripts/conditions.mjs refuses a comparison in a script of what is never of one type', () => {
  const lines = [
    "export const a = 'text'.length === 'x';",
    'export const b = 5n % 2n !== 0;',
    'export const c = [1, 2].map(x => x === null);',
    'const [, whole] = /^(a)/.exec(process.title) ?? [];',
    'export const d = whole !== undefined;',
    'export const e = process.argv[2] === undefined;',
    "export const f = x => x === undefined || x === 'a';",
    'export const g = 5n % 2n !== 0n;',
    "const [, first, last = ''] = /^(a)(b)?/.exec(process.title) ?? [];",
    'export const h = first !== undefined && last;',
  ];
  const at = mkdtempSync(join(tmpdir(), 'plicea-compared-'));
  try {
    for (const folder of ['src', 'scripts', 'test', '.github']) {
      mkdirSync(join(at, folder));
    }
    symlinkSync(resolve('node_modules'), join(at, 'node_modules'), 'junction');
    writeFileSync(join(at, 'scripts', 'code.mjs'), lines.join('\n') + '\n');
    const { status, stderr } = spawnSync(process.execPath, [resolve('scripts/conditions.mjs'), '--quiet'], {
      cwd: at,
      encoding: 'utf8',
    });
    const refused = [...stderr.matchAll(/^S3403 scripts\/code\.mjs\((\d+),/gm)].map(([, line]) => Number(line));
    assert.deepEqual(
      refused.toSorted((x, y) => x - y),
      [1, 2, 3, 5, 10],
      stderr,
    );
    assert.equal(status, 1);
  } finally {
    rmSync(at, { recursive: true, force: true });
  }
});
