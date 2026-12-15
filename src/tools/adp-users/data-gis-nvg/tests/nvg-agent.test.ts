/* What the agent does with NVG (etalii.adp spec 117, FR-030, contracts/agent.md): each function changes one element as
   a splice, leaving the rest of the file as it was, and what it adds is valid NVG 2.0.2. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { agent, describe } from '../service/agent/agent';
import { checks as checked } from '../service/checks/checks';

/* the fixtures' symbols are APP-6D, so the documents checked here say that is their symbol set, as their entry would */
const checks: typeof checked = file => checked({ ...file, keys: { symbolSet: 'app6d', ...file.keys } });

const SMALL = readFileSync('src/tools/adp-users/data-gis-nvg/tests/fixtures/small.nvg', 'utf8');
const run = (name: string, text: string, args: Record<string, unknown>, keys?: Record<string, string>) => {
  const fn = agent.functions.find(one => one.name === name);
  assert.ok(fn, name);
  return fn.run(text, args, keys ? { keys } : undefined);
};

test('the list of elements names each by its key, with its symbol', () => {
  const said = describe(SMALL);
  assert.match(said, /NVG 2\.0\.2, 2 elements/);
  assert.match(said, /- urn:unit:1: point, label "HQ 1", symbol app6d:10031000001211000000/);
});

test('a point and an area are added as valid NVG, and the rest of the file stays as it was', async () => {
  const point = run('add_point', SMALL, { at: { longitude: 5.3, latitude: 52.1 }, label: 'Depot' });
  const area = run('add_shape', point.document!, {
    type: 'polygon',
    places: [
      { longitude: 5.1, latitude: 52.0 },
      { longitude: 5.2, latitude: 52.0 },
      { longitude: 5.15, latitude: 52.1 },
    ],
    uri: 'urn:area:1',
  });
  const text = area.document!;
  assert.ok(text.startsWith(SMALL.slice(0, SMALL.indexOf('</nvg>'))));
  assert.match(text, /<point x="5\.3" y="52\.1" uri="urn:plicea:[a-z0-9]{10}" label="Depot"\/>/);
  assert.match(text, /<polygon points="5\.1,52 5\.2,52 5\.15,52\.1" uri="urn:area:1"\/>/);
  assert.deepEqual(await checks({ text }), []);
});

test('an attribute is set and removed in place, and an element removed with its line', () => {
  const labelled = run('set_attribute', SMALL, { key: 'urn:unit:1', name: 'label', value: 'HQ North' }).document!;
  assert.equal(labelled, SMALL.replace('label="HQ 1"', 'label="HQ North"'));
  const gone = run('remove_element', SMALL, { key: 'urn:line:1' }).document!;
  assert.equal(gone, SMALL.replace(/ {2}<polyline[^\n]*\n/, ''));
});

test('what is asked wrongly is refused in words', () => {
  assert.throws(() => run('remove_element', SMALL, { key: 'urn:none' }), /No element has the key "urn:none"/);
  assert.throws(() => run('add_point', SMALL, { at: { longitude: 200, latitude: 0 } }), /longitude is a number/);
  assert.throws(
    () => run('set_attribute', SMALL, { key: 'urn:unit:1', name: 'symbol', value: 'tank' }),
    /scheme and a code/,
  );
  assert.throws(
    () => run('add_point', SMALL.replace('</nvg>', ''), { at: { longitude: 1, latitude: 1 } }),
    /not well-formed/,
  );
});

test('find_symbols gives the codes of a symbol by what it stands for, in APP-6B and APP-6D, and changes nothing', () => {
  const found = run('find_symbols', SMALL, { search: 'infantry' });
  assert.equal(found.document, undefined);
  assert.match(found.said, /app6b:SFGPUCI-------- *, app6d:10031000001211000000/);
  const graphic = run('find_symbols', SMALL, { search: 'lines boundary', most: 3 });
  assert.match(graphic.said, /app6b:GFGPGLB--------.*a tactical graphic/);
  assert.match(run('find_symbols', SMALL, { search: 'no such thing at all' }).said, /^No symbol is called/);
  assert.throws(() => run('find_symbols', SMALL, { search: 'infantry', most: 0 }), /most is a whole number/);
});

test('a symbol of the other symbol set is refused: APP-6B where nothing is said, APP-6D where the entry says so', () => {
  const at = { longitude: 5.3, latitude: 52.1 };
  assert.match(
    run('add_point', SMALL, { at, symbol: 'app6b:SFGPUCI----D---' }).document!,
    /symbol="app6b:SFGPUCI----D---"/,
  );
  assert.throws(
    () => run('add_point', SMALL, { at, symbol: 'app6d:10031000001211000000' }),
    /The symbol set of this document is APP-6B/,
  );
  assert.throws(() => run('add_point', SMALL, { at, symbol: 'app6b:SFG' }), /is no APP-6B code/);
  const numeric = { symbolSet: 'app6d' };
  assert.ok(run('add_point', SMALL, { at, symbol: 'app6d:10031000001211000000' }, numeric).document);
  assert.throws(
    () => run('set_attribute', SMALL, { key: 'urn:unit:1', name: 'symbol', value: 'app6b:SFGPUCI----D---' }, numeric),
    /The symbol set of this document is APP-6D/,
  );
});

test('a modifier is set as a field of its own, typed as what it holds, and removed', () => {
  const named = run('set_modifier', SMALL, { key: 'urn:unit:1', modifier: 'T', value: '1-11' }).document!;
  assert.match(named, /modifiers="[^"]*T:1-11/);
  const fast = run('set_modifier', named, { key: 'urn:unit:1', modifier: 'Z', value: '30' }).document!;
  assert.match(fast, /T:1-11;Z:30|Z:30;T:1-11|T:1-11[^"]*Z:30/);
  assert.throws(
    () => run('set_modifier', fast, { key: 'urn:unit:1', modifier: 'Q', value: '400' }),
    /Course is a number from 0 to 359/,
  );
  assert.throws(
    () => run('set_modifier', fast, { key: 'urn:unit:1', modifier: 'W', value: 'tomorrow' }),
    /date-time group/,
  );
  assert.throws(
    () => run('set_modifier', fast, { key: 'urn:unit:1', modifier: 'ZZ', value: '1' }),
    /modifier is one of/,
  );
  const timed = run('set_modifier', fast, { key: 'urn:unit:1', modifier: 'W', value: '151200ZDEC2026' }).document!;
  assert.match(timed, /W:151200ZDEC2026/);
  const cleared = run('set_modifier', timed, { key: 'urn:unit:1', modifier: 'Z' }).document!;
  assert.doesNotMatch(cleared, /Z:30/);
});
