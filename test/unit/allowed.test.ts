/* The differences between two walks that are meant (test/e2e/allowed.mjs, test/golden/allowed.json): what an entry
   explains is counted as meant, and whatever is left of a difference makes the comparison fail. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
// @ts-expect-error a script of the tests, without types of its own
import { explained, forSystem } from '../e2e/allowed.mjs';

type Rule = {
  field?: string;
  step?: string;
  why: string;
  both?: string;
  from?: string;
  to?: string;
  either?: string;
  added?: string;
  near?: string;
  by?: number;
  recorded?: string;
  item?: string;
};
type Found = { step: number; label: string; field?: string; a?: string; b?: string; side?: string; meant: Rule[] };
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
  /* a step or a field only one walk has is a difference no entry about fields can explain */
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

test('steps are paired by their label, and a step only the second walk has is meant where an entry names it as added', () => {
  const a = [step('open', { doc: 'a' }), step('leave', { doc: 'bye' })];
  const b = [
    step('open', { doc: 'a' }),
    step('move', { doc: 'moved' }),
    step('move back', {}),
    step('leave', { doc: 'bye!' }),
  ];
  /* the step after the new ones is compared with its own, not with the one that took its place */
  assert.deepEqual(
    found([], a, b).map(one => [one.step, one.label, one.side ?? one.field, one.meant.length]),
    [
      [1, 'move', 'b', 0],
      [2, 'move back', 'b', 0],
      [1, 'leave', 'doc', 0],
    ],
  );
  const moving: Rule = { added: 'move( back)?', why: 'an item can be moved' };
  assert.deepEqual(
    found([moving], a, b).map(one => one.meant),
    [[moving], [moving], []],
  );
  /* the label is matched as a whole, and a step that is gone is never meant */
  assert.deepEqual(found([{ added: 'mov', why: 'part of a label' }], a, b)[0].meant, []);
  assert.deepEqual(
    found([{ added: '.*', why: 'anything' }], b, a).map(one => [one.label, one.side, one.meant.length]),
    [
      ['move', 'a', 0],
      ['move back', 'a', 0],
      ['leave', undefined, 0],
    ],
  );
});

test('a field both sides of which start as an entry says may differ as a whole', () => {
  const header: Rule = { field: 'doc', both: '^# Shared settings (for|of) ', why: 'the real file' };
  const a = [step('open', { doc: '# Shared settings for Sources. id: 1' })];
  assert.deepEqual(found([header], a, [step('open', { doc: '# Shared settings of this folder. id: 2' })])[0].meant, [
    header,
  ]);
  assert.deepEqual(found([header], a, [step('open', { doc: 'Something else' })])[0].meant, []);
});

test('a field that was one thing and is another, as an entry says, may differ as a whole, and only that way around', () => {
  const shows: Rule = { field: 'panels\\.\\w+\\.html', from: '^null$', to: '^<section', why: 'it shows now' };
  const walk = (html: string | null): object[] => [step('open', { panels: { properties: { html } } })];
  const [hidden, one, other] = [walk(null), walk('<section>Name</section>'), walk('<section>Kind</section>')];
  assert.deepEqual(found([shows], hidden, one)[0].meant, [shows]);
  /* the other way around it is a tool window that went out of sight, which the entry does not say */
  assert.deepEqual(found([shows], one, hidden)[0].meant, []);
  /* and where both walks have the field, it is compared as it is */
  assert.deepEqual(found([shows], one, other)[0].meant, []);
  assert.deepEqual(found([shows], one, one), []);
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

test('a number an entry names may differ a little, and no more than the entry says', () => {
  const place: Rule = {
    field: 'popups\\.\\d+',
    near: '(?<=^<div class="menu(?: flip)?" style=")left: ([\\d.]+)px',
    by: 5,
    why: 'a menu opens under its title, and where a title is follows the fonts of the system',
  };
  const menu = (left: number, more = '', flip = ''): object[] => [
    step('menu', {
      popups: [`<div class="menu${flip}" style="left: ${left}px; top: 36.5px;"><i>Undo</i>${more}</div>`],
    }),
  ];
  assert.deepEqual(found([place], menu(77.5625), menu(80.1))[0].meant, [place]);
  assert.deepEqual(found([place], menu(77.5625), menu(72.5625))[0].meant, [place]);
  /* further off than the entry says is a difference, to either side */
  assert.deepEqual(found([place], menu(77.5625), menu(82.6))[0].meant, []);
  assert.deepEqual(found([place], menu(77.5625), menu(72.5))[0].meant, []);
  assert.deepEqual(found([], menu(77.5625), menu(80.1))[0].meant, []);
  /* what stands beside the number is still compared: another menu at a place that is near is a difference, and so is
     what the entry's pattern does not find on one side */
  assert.deepEqual(found([place], menu(77.5625), menu(80.1, '<i>Redo</i>'))[0].meant, []);
  assert.deepEqual(found([place], menu(77.5625), menu(80.1, '', ' wide'))[0].meant, []);
  assert.deepEqual(found([place], menu(77.5625, '', ' flip'), menu(80.1))[0].meant, []);
  /* every number of a field has to be near the one in its place, and a field the entry is not about is not touched */
  const two: Rule = { field: 'doc', near: 'x="(\\d+)"', by: 2, why: 'two places' };
  const places = (a: number, b: number): object[] => [step('open', { doc: `<i x="${a}"></i><i x="${b}"></i>` })];
  assert.deepEqual(found([two], places(10, 20), places(11, 22))[0].meant, [two]);
  assert.deepEqual(found([two], places(10, 20), places(11, 23))[0].meant, []);
  assert.deepEqual(found([{ ...two, field: 'popups\\.0' }], places(10, 20), places(11, 22))[0].meant, []);
});

test('an entry that names the system the first walk was recorded on counts on every other system', () => {
  const fonts: Rule = { field: 'doc', near: '(\\d+)px', by: 2, recorded: 'linux', why: 'the fonts of a system' };
  const always: Rule = { field: 'doc', either: 'a|b', why: 'the branch' };
  assert.deepEqual(forSystem([fonts, always], 'linux'), [always]);
  assert.deepEqual(forSystem([fonts, always], 'darwin'), [fonts, always]);
  assert.deepEqual(forSystem([fonts, always], 'win32'), [fonts, always]);
});

test('an entry that names the steps it is about explains nothing in another step', () => {
  const fit: Rule = { step: 'docks: hide one', field: 'doc', either: 'scale\\([\\d.]+\\)', why: 'the canvas' };
  const shown: Rule = { step: 'docks: .*', field: 'docks\\.1', both: '^(?:true|false)$', why: 'the side' };
  const walk = (scale: string, hidden: boolean): object[] =>
    ['docks: hide one', 'docks: default layout', 'explorer: search'].map(label =>
      step(label, { doc: `<i style="scale(${scale})">`, docks: [false, hidden] }),
    );
  assert.deepEqual(
    found([fit, shown], walk('1', true), walk('0.9', false)).map(one => [one.label, one.field, one.meant]),
    [
      ['docks: hide one', 'doc', [fit]],
      ['docks: hide one', 'docks.1', [shown]],
      ['docks: default layout', 'doc', []],
      ['docks: default layout', 'docks.1', [shown]],
      ['explorer: search', 'doc', []],
      ['explorer: search', 'docks.1', []],
    ],
  );
  /* the label of a step is matched as a whole, as the name of a field is */
  assert.deepEqual(found([{ ...fit, step: 'docks' }], walk('1', true), walk('0.9', true))[0].meant, []);
});

test('the entries that are kept say what they are about, how, and why', () => {
  const rules = JSON.parse(readFileSync('test/golden/allowed.json', 'utf8')) as Rule[];
  assert.ok(rules.length > 0);
  for (const rule of rules) {
    const ways = (['both', 'from', 'either', 'added', 'near', 'item'] as const).filter(way => rule[way] !== undefined);
    assert.equal(ways.length, 1, `${rule.why}: an entry says what is meant in one way`);
    /* an entry about a step that is new names the step, one about an item that is new the item, and one about fields
       the fields */
    if (ways[0] !== 'added' && ways[0] !== 'item') {
      assert.doesNotThrow(() => new RegExp(present(rule.field, 'rule.field')), rule.why);
    }
    /* the pattern of an item that is new has the id of the item as its first group */
    if (ways[0] === 'item') {
      assert.match(present(rule.item, 'rule.item'), /\(ID\\d\+\)/, rule.why);
    }
    assert.doesNotThrow(() => new RegExp(present(rule[ways[0]], 'rule[ways[0]]')), rule.why);
    /* one that says what a field was says what it is as well */
    if (ways[0] === 'from') {
      assert.doesNotThrow(() => new RegExp(present(rule.to, 'rule.to')), rule.why);
    }
    /* and one that is about some steps only names them */
    if (rule.step !== undefined) {
      assert.doesNotThrow(() => new RegExp(present(rule.step, 'rule.step')), rule.why);
    }
    assert.ok(rule.why.length > 30, `an entry does not say why: ${JSON.stringify(rule)}`);
    /* a number that may differ a little says by how much, and on which system the first walk was recorded: on that
       system the number is compared as it is */
    if (ways[0] === 'near') {
      assert.ok(
        present(rule.by, 'rule.by') > 0 && present(rule.by, 'rule.by') < 25 && rule.recorded === 'linux',
        rule.why,
      );
    }
    assert.deepEqual(
      Object.keys(rule)
        .filter(key => key !== 'step' || ways[0] === 'added')
        .sort(),
      (ways[0] === 'added'
        ? ['added', 'why']
        : ways[0] === 'item'
          ? ['item', 'why']
          : ways[0] === 'near'
            ? ['field', 'near', 'by', 'recorded', 'why']
            : ways[0] === 'from'
              ? ['field', 'from', 'to', 'why']
              : ['field', ways[0], 'why']
      ).sort(),
    );
  }
});

test('an item only the second walk has, which an entry names, does not shift the number of every id after it', () => {
  /* the ids of a walk are numbered in the order they show, the hashes of its commits with them: an item the examples
     gained would be a difference in every id and hash after it */
  const row = (id: string, name: string): string => `<div class="row" data-id="${id}"><span>${name}</span></div>`;
  const a = [
    step('open', { explorer: row('ID0', 'Ingestion') + row('ID1', 'Schemas'), status: 'ID ID1', git: 'HASH2' }),
    step('next', { doc: '<b data-id="ID3">Portal</b> of ID1 at HASH2' }),
  ];
  const b = [
    step('open', {
      explorer: row('ID0', 'Ingestion') + row('ID1', 'Flow') + row('ID2', 'Schemas'),
      status: 'ID ID2',
      git: 'HASH3',
    }),
    step('next', { doc: '<b data-id="ID4">Portal</b> of ID2 at HASH3' }),
  ];
  assert.deepEqual(
    found([], a, b).map(one => one.field),
    ['explorer', 'status', 'git', 'doc'],
  );
  const gained: Rule = { item: 'data-id="(ID\\d+)"><span>Flow</span>', why: 'the example gained a drawing' };
  const shown: Rule = {
    field: 'explorer',
    either: '(?:<div class="row" data-id="ID\\+\\d+"><span>Flow</span></div>)?<div class="row" data-id="ID1">',
    why: 'the row of the drawing',
  };
  /* with the item named, what is left is the row itself, under an id that says it is a new one */
  const [left, ...rest] = found([gained], a, b);
  assert.deepEqual(rest, []);
  assert.deepEqual([left.field, left.meant], ['explorer', []]);
  assert.equal(left.b, row('ID0', 'Ingestion') + row('ID+0', 'Flow') + row('ID1', 'Schemas'));
  /* which an entry about that field explains as any other difference */
  assert.deepEqual(
    found([gained, shown], a, b).map(one => [one.field, one.meant]),
    [['explorer', [shown]]],
  );
  /* an item that is not there shifts nothing, and another item that is new is still a difference */
  const absent: Rule = { item: 'data-id="(ID\\d+)"><span>Sketch</span>', why: 'not there' };
  assert.equal(found([absent], a, b).length, 4);
  assert.deepEqual(found([gained, absent, shown], a, a), []);
  const more = [
    step('open', {
      explorer: row('ID0', 'Ingestion') + row('ID1', 'Flow') + row('ID2', 'Schemas') + row('ID3', 'More'),
      status: 'ID ID2',
      git: 'HASH4',
    }),
    step('next', { doc: '<b data-id="ID5">Portal</b> of ID2 at HASH4' }),
  ];
  assert.deepEqual(
    found([gained, shown], a, more).map(one => [one.field, one.meant.length]),
    [
      ['explorer', 0],
      ['git', 0],
      ['doc', 0],
    ],
  );
  /* two items that are named are both taken out of the numbering, in the order their entries are listed */
  const second: Rule = { item: 'data-id="(ID\\d+)"><span>More</span>', why: 'and another' };
  assert.deepEqual(
    found([gained, second], a, more).map(one => [one.field, one.b]),
    [['explorer', row('ID0', 'Ingestion') + row('ID+0', 'Flow') + row('ID1', 'Schemas') + row('ID+1', 'More')]],
  );
});
