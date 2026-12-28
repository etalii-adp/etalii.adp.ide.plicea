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
] as const;

test('an error is let go by name, and no module hands out what others may change', () => {
  const said = refusedBy(
    '.oxlintrc.json',
    ROWS.map(([line]) => line),
  );
  assert.deepEqual(
    said.map(rules => rules.filter(rule => /no-silent-catch|no-shared-instance/.test(rule))),
    ROWS.map(([, by]) => (by ? [by] : [])),
  );
});
