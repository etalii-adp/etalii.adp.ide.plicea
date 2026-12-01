/* The differences between two walks that are meant (test/e2e/allowed.mjs, test/golden/allowed.json): what an entry
   explains is counted as meant, and whatever is left of a difference makes the comparison fail. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
// @ts-expect-error a script of the tests, without types of its own
import { explained } from '../e2e/allowed.mjs';

type Rule = { field: string; why: string; both?: string; either?: string };
type Found = { step: number; label: string; field?: string; a?: string; b?: string; meant: Rule[] };
const step = (label: string, fields: Record<string, unknown>): Record<string, unknown> => ({ label, ...fields });
const found = (rules: Rule[], a: object[], b: object[]): Found[] => explained(rules, a, b) as Found[];

test('two walks that are the same differ in nothing, and what no entry explains is a difference', () => {
  const walk = [step('open', { doc: '<p>a</p>', panels: { git: { html: 'develop' } } })];
  assert.deepEqual(found([], walk, walk), []);
  const other = [step('open', { doc: '<p>b</p>', panels: { git: { html: 'develop' } } })];
  const [one, ...rest] = found([], walk, other);
  assert.deepEqual(rest, []);
  assert.deepEqual(
    [one.step, one.label, one.field, one.a, one.b, one.meant],
    [0, 'open', 'doc', '<p>a</p>', '<p>b</p>', []],
  );
  /* a step or a field only one walk has is a difference no entry can explain */
  const everything: Rule = { field: '.*', both: '^', why: 'anything' };
  assert.deepEqual(found([everything], walk, [...walk, step('more', {})])[0].meant, []);
  assert.equal(
    found([{ field: 'doc', either: 'x', why: 'x' }], walk, [step('open', { doc: '<p>a</p>' })])[0].field,
    'panels.git.html',
  );
});

test("texts an entry names as standing in each other's place are the same text, in the fields it is about", () => {
  const refs: Rule = { field: 'panels\\.\\w+\\.html', either: 'v0\\.3\\.0|develop', why: 'the branch' };
  const a = [step('open', { panels: { git: { html: '<b>v0.3.0</b> on v0.3.0' } }, doc: 'v0.3.0' })];
  const b = [step('open', { panels: { git: { html: '<b>develop</b> on develop' } }, doc: 'v0.3.0' })];
  assert.deepEqual(
    found([refs], a, b).map(one => [one.field, one.meant]),
    [['panels.git.html', [refs]]],
  );
  /* what is left beside them is still a difference */
  const more = [step('open', { panels: { git: { html: '<b>develop</b> on develop!' } }, doc: 'v0.3.0' })];
  assert.deepEqual(found([refs], a, more)[0].meant, []);
  /* and a field the entry is not about is not touched by it: the name of a field is matched as a whole */
  const elsewhere = [step('open', { panels: { git: { html: '<b>v0.3.0</b> on v0.3.0' } }, doc: 'develop' })];
  assert.deepEqual(
    found([refs], a, elsewhere).map(one => [one.field, one.meant]),
    [['doc', []]],
  );
  assert.deepEqual(found([{ ...refs, field: 'do' }], a, elsewhere)[0].meant, []);
});

test('a field both sides of which start as an entry says may differ as a whole', () => {
  const header: Rule = { field: 'doc', both: '^# Shared settings (for|of) ', why: 'the real file' };
  const a = [step('open', { doc: '# Shared settings for Sources. id: 1' })];
  assert.deepEqual(found([header], a, [step('open', { doc: '# Shared settings of this folder. id: 2' })])[0].meant, [
    header,
  ]);
  assert.deepEqual(found([header], a, [step('open', { doc: 'Something else' })])[0].meant, []);
});

test('several entries take part in one field, in the order they are listed', () => {
  const row: Rule = {
    field: 'html',
    either: '<b>(main|develop)</b>( <i>[^<]*</i>)?',
    why: 'a row with what it follows',
  };
  const refs: Rule = { field: 'html', either: 'main|develop', why: 'the branch' };
  const a = [step('open', { html: '<b>main</b> on main' })];
  const b = [step('open', { html: '<b>develop</b> <i>a folder</i> on develop' })];
  assert.deepEqual(found([row, refs], a, b)[0].meant, [row, refs]);
  /* the other way around the branch is taken out of the row first, and the row is no longer found */
  assert.deepEqual(found([refs, row], a, b)[0].meant, []);
  /* an entry that changes nothing of a field is not one that explains it */
  const idle: Rule = { field: 'html', either: 'nothing of this', why: 'nothing' };
  assert.deepEqual(found([idle, row, refs], a, b)[0].meant, [row, refs]);
});

test('the entries that are kept say what they are about, how, and why', () => {
  const rules = JSON.parse(readFileSync('test/golden/allowed.json', 'utf8')) as Rule[];
  assert.ok(rules.length > 0);
  for (const rule of rules) {
    const ways = (['both', 'either'] as const).filter(way => rule[way] !== undefined);
    assert.equal(ways.length, 1, `${rule.why}: an entry says what is meant in one way`);
    assert.doesNotThrow(() => new RegExp(rule.field), rule.why);
    assert.doesNotThrow(() => new RegExp(rule[ways[0]]!), rule.why);
    assert.ok(rule.why.length > 30, `an entry does not say why: ${JSON.stringify(rule)}`);
    assert.deepEqual(Object.keys(rule).sort(), ['field', ways[0], 'why'].sort());
  }
});
