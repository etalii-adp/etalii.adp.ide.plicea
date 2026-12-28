/* The lint rules that hold the architecture principles (scripts/lint-rules-architecture.mjs), as `npm run lint` runs
   them: each refuses what it is for, and leaves the way that is written instead. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { refusedBy } from './lint-refused';

const ROWS = [
  ['export const a = (p: Promise<void>): Promise<void> => p.catch(() => undefined);', 'plicea(no-silent-catch)'],
  ['export const b = (p: Promise<void>): Promise<void | null> => p.catch(() => null);', 'plicea(no-silent-catch)'],
  ['export const c = (p: Promise<void>): Promise<void> => p.catch(() => {});', 'plicea(no-silent-catch)'],
  ['export function d(run: () => void): void { try { run(); } catch { /* it goes on */ } }', 'plicea(no-silent-catch)'],
  ["export const e = (p: Promise<void>): Promise<void> => p.catch(ignored('a'));", undefined],
  ['export const f = (p: Promise<number[]>): Promise<number[]> => p.catch(() => []);', undefined],
  ['export const g = new Map<string, string>();', 'plicea(no-shared-instance)'],
  ['export const h = new Set<string>();', 'plicea(no-shared-instance)'],
  ['export let i = 0;', 'plicea(no-shared-instance)'],
  ["export const j: ReadonlySet<string> = new Set(['a']);", undefined],
  ["export const k: ReadonlyMap<string, string> = new Map([['a', 'b']]);", undefined],
  ['const kept = new Map<string, string>();', undefined],
  ['export const l = (key: string): string | undefined => kept.get(key);', undefined],
  ["export * from './wire';", 'plicea(listed-exports)'],
  ["export * as wire from './wire';", 'plicea(listed-exports)'],
  ["export { type Wire, wired } from './wire';", undefined],
  ['export const m = (a: string, token: string): boolean => a === token;', 'plicea(secret-in-steady-time)'],
  ["export const n = (api: string): boolean => api === 'a';", 'plicea(secret-in-steady-time)'],
  [
    'export const o = (a: { hash: string }, hash: string): boolean => a.hash !== hash;',
    'plicea(secret-in-steady-time)',
  ],
  ['export const p = (token?: string): boolean => token === undefined;', undefined],
  ['export const q = (a: string, name: string): boolean => a === name;', undefined],
] as const;

test('an error is let go by name, no module hands out what others may change, what it offers is named, and a secret is compared in steady time', () => {
  const said = refusedBy(
    '.oxlintrc.json',
    ROWS.map(([line]) => line),
  );
  assert.deepEqual(
    said.map(rules => rules.filter(rule => /no-silent-catch|no-shared-instance|listed-exports|steady-time/.test(rule))),
    ROWS.map(([, by]) => (by ? [by] : [])),
  );
});

const said = (lines: readonly string[], rule: RegExp): string[][] =>
  refusedBy('.oxlintrc.json', lines).map(rules => rules.filter(one => rule.test(one)));

test('the environment is read in one module, and nothing is written as markup', () => {
  const rows = [
    ['export const a = process.env.PATH;', 'plicea(environment-in-one-place)'],
    ["export const b = process['env'];", 'plicea(environment-in-one-place)'],
    ['const { env } = process;', 'plicea(environment-in-one-place)'],
    ["import { env as c } from 'node:process';", 'plicea(environment-in-one-place)'],
    ["export const d = 'process.env.PATH';", undefined],
    ['export const e = process.platform;', undefined],
    ['export const f = (box: Element, text: string): void => void (box.innerHTML = text);', 'plicea(no-html-as-text)'],
    ["export const g = (box: Element): void => { box.outerHTML += '<b>'; };", 'plicea(no-html-as-text)'],
    [
      "export const h = (b: Element, t: string): void => { b.insertAdjacentHTML('beforeend', t); };",
      'plicea(no-html-as-text)',
    ],
    ['export const i = (text: string): void => { document.write(text); };', 'plicea(no-html-as-text)'],
    ['export const j = (box: Element, text: string): void => void (box.textContent = text);', undefined],
    ['export const k = (box: Element): string => box.innerHTML;', undefined],
  ] as const;
  assert.deepEqual(
    said(
      rows.map(([line]) => line),
      /environment-in-one-place|no-html-as-text/,
    ),
    rows.map(([, by]) => (by ? [by] : [])),
  );
});

test('a module does nothing to the page, the window or the process as it is imported', () => {
  const by = 'plicea(no-act-on-import)';
  const module = [
    ['const root = document.documentElement;', undefined],
    ["root.classList.add('ready');", by],
    ["addEventListener('load', () => undefined);", by],
    ["if (typeof window !== 'undefined') { window.addEventListener('blur', () => undefined); }", by],
    ["process.on('exit', () => undefined);", by],
    ["document.title = 'Plicea';", by],
    ["export function start(): void { document.title = 'Plicea'; }", undefined],
    ['start();', by],
    ["const still = matchMedia('(prefers-reduced-motion: reduce)').matches;", undefined],
    ['const later = () => setTimeout(start, 1);', undefined],
  ] as const;
  assert.deepEqual(
    said(
      module.map(([line]) => line),
      /no-act-on-import/,
    ),
    module.map(([, one]) => (one ? [one] : [])),
  );
  /* an entry point, which nothing imports, calls what it is there for */
  assert.deepEqual(said(["function start(): void { document.title = 'Plicea'; }", 'start();'], /no-act-on-import/), [
    [],
    [],
  ]);
});
