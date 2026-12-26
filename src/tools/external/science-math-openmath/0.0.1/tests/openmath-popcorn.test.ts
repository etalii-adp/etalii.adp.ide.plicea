/* Popcorn, the linear syntax of OpenMath (format/popcorn.ts, etalii.adp spec 122, part D): what is typed means what it
   says, what is wrong is said with where, and every object of the carried dictionaries that Popcorn can write is read
   back as the same object. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  mapped,
  readOpenMath,
  sameOm,
  unwritten,
  omXml,
  oma,
  oms,
  omv,
  omi,
  ombind,
  omattr,
  ome,
  omr,
  withId,
  type Om,
} from '../../../../libraries/library-math/0.0.1/public';
import { carriedDictionaries } from '../format/dictionaries';
import { popcornOf } from '../format/popcorn-of';
import { readPopcorn } from '../format/popcorn';
import { present } from '../../../../../core/platform/present';

const read = (text: string): Om => {
  const result = readPopcorn(text);
  assert.ok(result.om, `${text}: ${result.fault?.message}`);
  return result.om;
};
const plus = oms('arith1', 'plus');
const minus = oms('arith1', 'minus');
const times = oms('arith1', 'times');

test('what is typed means what it says', () => {
  const cases: Array<[string, Om]> = [
    ['$x + 1', oma(plus, omv('x'), omi(1))],
    ['$a + $b + $c', oma(plus, omv('a'), omv('b'), omv('c'))],
    ['($a + $b) + $c', oma(plus, oma(plus, omv('a'), omv('b')), omv('c'))],
    ['$a - $b - $c', oma(minus, oma(minus, omv('a'), omv('b')), omv('c'))],
    ['$a + $b - $c', oma(minus, oma(plus, omv('a'), omv('b')), omv('c'))],
    ['2 * $x ^ 2', oma(times, omi(2), oma(oms('arith1', 'power'), omv('x'), omi(2)))],
    ['-5', omi(-5)],
    ['-$x', oma(oms('arith1', 'unary_minus'), omv('x'))],
    ['$x ^ -1', oma(oms('arith1', 'power'), omv('x'), omi(-1))],
    ['transc1.sin($x)', oma(oms('transc1', 'sin'), omv('x'))],
    [
      'fns1.lambda[$x -> $x ^ 2]',
      ombind(oms('fns1', 'lambda'), [omv('x')], oma(oms('arith1', 'power'), omv('x'), omi(2))),
    ],
    ['$x{cdbase.type -> setname1.R}', omattr([{ key: oms('cdbase', 'type'), value: oms('setname1', 'R') }], omv('x'))],
    ['aritherror.division_by_zero!($x)', ome(oms('aritherror', 'division_by_zero'), omv('x'))],
    ['#f1', omr('#f1')],
    ['($x + 1):f1', withId(oma(plus, omv('x'), omi(1)), 'f1')],
    ['[1, 2]', oma(oms('list1', 'list'), omi(1), omi(2))],
    ['{1, 2}', oma(oms('set1', 'set'), omi(1), omi(2))],
    [
      '$x = 1 and $y < 2',
      oma(
        oms('logic1', 'and'),
        oma(oms('relation1', 'eq'), omv('x'), omi(1)),
        oma(oms('relation1', 'lt'), omv('y'), omi(2)),
      ),
    ],
    ['1 // 3', oma(oms('nums1', 'rational'), omi(1), omi(3))],
    ['1 .. 10', oma(oms('interval1', 'interval'), omi(1), omi(10))],
    ['0x1F', omi('x1F')],
    ['"a\\"b"', { kind: 'OMSTR', text: 'a"b' }],
  ];
  for (const [text, expected] of cases) {
    assert.ok(sameOm(read(text), expected), `${text} read as ${omXml(read(text))}`);
  }
});

test('what is wrong is said with where', () => {
  assert.match(present(readPopcorn('').fault, "readPopcorn('').fault").message, /empty/);
  assert.match(present(readPopcorn('$x +').fault, "readPopcorn('$x +').fault").message, /ends before/);
  const wrong = readPopcorn('$x + + 1');
  assert.equal(wrong.fault?.line, 1);
  assert.equal(wrong.fault.column, 6);
  assert.equal(popcornOf({ kind: 'OMB', text: 'AAAA' }), undefined);
});

/* a float is the same number however its decimals are written: Popcorn writes 10 as 10.0 */
const valued = (om: Om): Om =>
  om.kind === 'OMF' && om.dec !== undefined ? { ...om, dec: String(Number(om.dec)) } : mapped(om, valued);

test('every object of the carried dictionaries that Popcorn writes is read back as it was', () => {
  let count = 0;
  const wrong: string[] = [];
  for (const dictionary of carriedDictionaries()) {
    for (const xml of dictionary.objects) {
      for (const { om } of readOpenMath(xml).objects) {
        const plain = unwritten(om);
        const text = popcornOf(plain);
        if (text === undefined) {
          continue;
        }
        count++;
        const again = readPopcorn(text);
        if (!again.om || !sameOm(valued(plain), valued(again.om))) {
          wrong.push(`${dictionary.name}: ${text}\n  ${again.fault?.message ?? omXml(present(again.om, 'again.om'))}`);
        }
      }
    }
  }
  assert.ok(count > 300, `only ${count} objects`);
  assert.deepEqual(wrong.slice(0, 10), []);
});
