/* What is read of a TypeScript or JavaScript file for the canvas of a Node.js project (model/source.ts): its module, its types
   and its exported functions, with what they extend and the members others reach, from text no compiler has seen. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { moduleName, typesInSource } from '../format/source';

const read = (text: string, file = 'src/outages/outage.ts') => typesInSource(text, file);
/* what is declared, without the module, each as its form and full name */
const declared = (text: string): string[] =>
  read(text)
    .filter(one => one.form !== 'module')
    .map(one => `${one.form} ${one.fullName}`);
const only = (text: string, name: string) => {
  const found = read(text).find(one => one.fullName === name);
  assert.ok(found, name);
  return found;
};

test('the classes, interfaces, types, enums and exported functions of a file are read', () => {
  const text = `
import { Clock } from './clock.ts';
export interface Outage { id: string }
interface Hidden { a: number }
export type Cause = 'weather' | "equipment";
export enum State { Open, Closed = 'closed' }
export const enum Level { Low, High }
export abstract class Rule {}
class Own {}
export default class extends Rule {}
export function minutesOf(outage: Outage): number { return 0 }
function helper() {}
export const costOf = (outage: Outage, rate = 1): number => 1;
export const RATE = 4;
export async function load() {}
`;
  assert.deepEqual(declared(text), [
    'interface Outage',
    'interface Hidden',
    'type Cause',
    'enum State',
    'enum Level',
    'class Rule',
    'class Own',
    'class default',
    'function minutesOf',
    'function costOf',
    'function load',
  ]);
  assert.deepEqual(only(text, 'Cause').members, ['weather', 'equipment']);
  assert.deepEqual(only(text, 'State').members, ['Open', 'Closed']);
  assert.deepEqual(only(text, 'Rule').modifiers, ['export', 'abstract']);
  assert.deepEqual(only(text, 'default').bases, ['Rule']);
  assert.deepEqual(only(text, 'costOf').members, ['outage', 'rate']);
  assert.equal(only(text, 'Outage').line, 3);
});

test('a class has the members others reach, with those its constructor makes and its accessors', () => {
  const text = `
@Injectable({ in: 'root' })
export class OutageStore<T extends Outage> extends Store<Map<string, T>> implements Reader<T>, Disposable {
  static #count = 0
  private readonly kept = new Map<string, T>()
  protected limit = 10
  readonly names: readonly string[] = ['a', 'b']
  @Input() label = 'x'
  onChange = (one: T): void => {
    this.count()
  }
  constructor(private readonly clock: Clock, readonly region: string, other: number) { super() }
  get size(): number { return 1 }
  set size(value: number) {}
  async *all<K>(from: K): AsyncIterable<T> { if (from) { return } }
  find(id: string): { one: T } | undefined {
    return undefined
  }
  private forget(): void {}
}`;
  const store = only(text, 'OutageStore');
  assert.equal(store.name, 'OutageStore<T extends Outage>');
  assert.deepEqual(store.bases, ['Store<Map<string, T>>', 'Reader<T>', 'Disposable']);
  assert.deepEqual(store.members, ['limit', 'names', 'label', 'onChange', 'region', 'size', 'all()', 'find()']);
});

test('an interface has its members however they are ended, and a type literal of an alias its own', () => {
  const text = `
export interface Repository<T> extends Reader<T>, Writer<T> {
  readonly byId: Map<string, T>
  find(id: string): Promise<T>
  list?(options: { limit: number, from: string }): T[],
  [key: string]: unknown
  new (): T;
}
export type Options = Shared & {
  retries: number;
  onError?: (error: Error) => void;
};
export type Shape = Circle | Square<number>;
export type Later = ReturnType<typeof load>;`;
  const repository = only(text, 'Repository');
  assert.deepEqual(repository.members, ['byId', 'find()', 'list()']);
  assert.deepEqual(repository.bases, ['Reader<T>', 'Writer<T>']);
  const options = only(text, 'Options');
  assert.deepEqual([options.members, options.bases], [['retries', 'onError'], ['Shared']]);
  assert.deepEqual(only(text, 'Shape').members, ['Circle', 'Square<number>']);
  assert.deepEqual(only(text, 'Later').members, []);
});

test('a module has what it exports and the files beside it that it takes from', () => {
  const text = `
import type { Outage } from './outage.ts';
import express from 'express';
// import { gone } from './gone.ts';
export { longerThan, type Summary as Sum } from "../summary";
export * from './region';
export const LIMIT = 3;
export function serve() {}
const own = 1;
export default own;`;
  const module = only(text, './outage');
  assert.equal(module.form, 'module');
  assert.deepEqual(module.members, ['longerThan', 'Sum', 'LIMIT', 'serve()', 'default', '* of ./region']);
  assert.deepEqual(module.bases, ['./outage', '../summary', './region']);
  /* a file that exports nothing is no module to show */
  assert.deepEqual(
    read('const a = 1; run(a);').map(one => one.fullName),
    [],
  );
  assert.deepEqual(only('class A {}\nmodule.exports = { A, run: go };\nexports.other = 1;', './outage').members, [
    'A',
    'run',
    'other',
  ]);
});

test('a module is called by its file, and an index by its folder', () => {
  assert.equal(moduleName('src/rules/index.ts'), 'rules/index');
  assert.equal(moduleName('index.ts'), 'index');
  assert.equal(moduleName('src/outage.service.ts'), 'outage.service');
});

test('what is in a comment, a text, a template or a pattern declares nothing', () => {
  const text = [
    '/* export class A {} */',
    "const a = 'export class B {}';",
    'const b = `${`export class C {`} } export class D {}`;',
    'const c = /[/"]class E {/g;',
    'const d = 4 / 2; export class F {} // "',
    'namespace Grid { export class Feeder { name = "}" } }',
  ].join('\n');
  assert.deepEqual(declared(text), ['class F', 'class Grid.Feeder']);
});
