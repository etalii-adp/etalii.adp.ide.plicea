/* The lint rules that hold what the architecture principles ask of a template (scripts/lint-rules-views.mjs), as
   `npm run lint` runs them: each refuses what it is for, and leaves the way that is written instead. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { refusedBy } from './lint-refused';

const TEMPLATE = [
  ["import { useState } from 'preact/hooks';", undefined],
  ['export const words = (n: number): string => `${n} rows`;', 'plicea(template-holds-markup)'],
  ['export function put(area: HTMLElement): void { render(<Part />, area); }', 'plicea(template-holds-markup)'],
  ['const WIDTH = 12;', 'plicea(template-holds-markup)'],
  ['export const Part = () => <p>{words(WIDTH)}</p>;', undefined],
  ['const row = (name: string) => <li>{name}</li>;', undefined],
  ["export const Rows = () => <ul>{row('a')}</ul>;", undefined],
  ['export const Kept = () => { const [n] = useState(0); return <p>{n}</p>; };', 'plicea(hook-beside-template)'],
  ['export const Named = () => { const { n } = useNamed(); return <p>{n}</p>; };', undefined],
  ['export const Choice = () => <select />;', 'plicea(one-dropdown)'],
  ['export const Chosen = () => <Dropdown value="a" />;', undefined],
] as const;
const MODULE = [
  ["export const asked = () => h('select', {});", 'plicea(one-dropdown)'],
  ["export const drawn = () => h('ul', {});", undefined],
  ['export const words = (n: number): string => `${n} rows`;', undefined],
  ['export const useNamed = () => useState(0);', undefined],
] as const;

const OF_VIEWS = /template-holds-markup|hook-beside-template|one-dropdown/;
for (const [name, rows] of [
  ['part.tsx', TEMPLATE],
  ['part.ts', MODULE],
] as const) {
  test(`what a template may hold and draw, in ${name}`, () => {
    const said = refusedBy(
      '.oxlintrc.json',
      rows.map(([line]) => line),
      name,
    );
    assert.deepEqual(
      said.map(rules => rules.filter(rule => OF_VIEWS.test(rule))),
      rows.map(([, by]) => (by ? [by] : [])),
    );
  });
}
