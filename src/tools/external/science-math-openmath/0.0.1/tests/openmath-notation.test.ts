/* The notation of the OpenMath Designer (format/notations.ts over library-math/notation.ts, etalii.adp spec 122, part C):
   every object of the carried dictionaries' examples and formal properties turns into the tree it is drawn as and back
   into the same object; every symbol of the official dictionaries has a form of its own; and what a person types means
   what it says. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  readOpenMath,
  rowOfOm,
  meaningOf,
  sameOm,
  unwritten,
  omXml,
  oma,
  oms,
  omv,
  omi,
  ombind,
  formulaOfLinear,
  type Om,
} from '../../../../libraries/library-math/0.0.1/public';
import { carriedDictionaries } from '../format/dictionaries';
import { notationsOf, hasNotation } from '../format/notations';

const notations = notationsOf();
const roundTrip = (om: Om): Om => meaningOf(rowOfOm(om, notations), notations).om;

test('every example object of the carried dictionaries comes back as it was', () => {
  let count = 0;
  const wrong: string[] = [];
  for (const dictionary of carriedDictionaries()) {
    for (const xml of dictionary.objects) {
      const read = readOpenMath(xml);
      for (const { om } of read.objects) {
        count++;
        const plain = unwritten(om);
        const again = roundTrip(plain);
        if (!sameOm(plain, again)) {
          wrong.push(`${dictionary.name}: ${omXml(plain)}\n  came back as ${omXml(again)}`);
        }
      }
    }
  }
  assert.ok(count >= 300, `${count} objects`);
  assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} of ${count} differ`);
});

test('every symbol of the official dictionaries has a form of its own', () => {
  const official = carriedDictionaries().filter(
    one =>
      one.status === 'official' &&
      ![
        'meta',
        'metagrp',
        'metasig',
        'altenc',
        'mathmlattr',
        'mathmltypes',
        'error',
        'scscp1',
        'scscp2',
        'sts',
      ].includes(one.name),
  );
  const missing = official.flatMap(one =>
    one.symbols.filter(symbol => !hasNotation(symbol)).map(symbol => `${symbol.cd}.${symbol.name}`),
  );
  assert.deepEqual(missing, []);
});

const typed = (linear: string): Om => meaningOf(formulaOfLinear(linear), notations).om;

test('what is typed means what it says', () => {
  assert.ok(sameOm(typed('x+1'), oma(oms('arith1', 'plus'), omv('x'), omi(1))));
  assert.ok(sameOm(typed('a+b+c'), oma(oms('arith1', 'plus'), omv('a'), omv('b'), omv('c'))));
  assert.ok(sameOm(typed('2x'), oma(oms('arith1', 'times'), omi(2), omv('x'))));
  assert.ok(sameOm(typed('x^2'), oma(oms('arith1', 'power'), omv('x'), omi(2))));
  assert.ok(sameOm(typed('\\frac{a}{b}'), oma(oms('arith1', 'divide'), omv('a'), omv('b'))));
  assert.ok(sameOm(typed('\\sin(x)'), oma(oms('transc1', 'sin'), omv('x'))));
  assert.ok(sameOm(typed('-x'), oma(oms('arith1', 'unary_minus'), omv('x'))));
  assert.ok(sameOm(typed('a=b'), oma(oms('relation1', 'eq'), omv('a'), omv('b'))));
  assert.ok(
    sameOm(typed('(a+b)c'), oma(oms('arith1', 'times'), oma(oms('arith1', 'plus'), omv('a'), omv('b')), omv('c'))),
  );
  assert.ok(sameOm(typed('n!'), oma(oms('integer1', 'factorial'), omv('n'))));
  const lambda = (name: string, body: Om): Om => ombind(oms('fns1', 'lambda'), [omv(name)], body);
  assert.ok(
    sameOm(
      typed('\\int_{0}^{1} x^2 dx'),
      oma(
        oms('calculus1', 'defint'),
        oma(oms('interval1', 'interval'), omi(0), omi(1)),
        lambda('x', oma(oms('arith1', 'power'), omv('x'), omi(2))),
      ),
    ),
    omXml(typed('\\int_{0}^{1} x^2 dx')),
  );
  assert.ok(
    sameOm(
      typed('\\sum_{k=1}^{n} k'),
      oma(oms('arith1', 'sum'), oma(oms('interval1', 'integer_interval'), omi(1), omv('n')), lambda('k', omv('k'))),
    ),
    omXml(typed('\\sum_{k=1}^{n} k')),
  );
});
