/* What the agent does with NVG (etalii.adp spec 117, FR-030, contracts/agent.md): each function changes one element as
   a splice, leaving the rest of the file as it was, and what it adds is valid NVG 2.0.2. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { agent, describe } from '../service/agent/agent';
import { checks as checked } from '../service/checks/checks';
import { present } from '../../../../../core/platform/present';

/* the fixtures' symbols are APP-6D, so the documents checked here say that is their symbol set, as their entry would */
const checks: typeof checked = file => checked({ ...file, keys: { symbolSet: 'app6d', ...file.keys } });

const SMALL = readFileSync('src/tools/adp-users/data-gis-nvg/0.0.1/tests/fixtures/small.nvg', 'utf8');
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
  const area = run('add_shape', present(point.document, 'point.document'), {
    type: 'polygon',
    places: [
      { longitude: 5.1, latitude: 52.0 },
      { longitude: 5.2, latitude: 52.0 },
      { longitude: 5.15, latitude: 52.1 },
    ],
    uri: 'urn:area:1',
  });
  const text = present(area.document, 'area.document');
  assert.ok(text.startsWith(SMALL.slice(0, SMALL.indexOf('</nvg>'))));
  assert.match(text, /<point x="5\.3" y="52\.1" uri="urn:plicea:[a-z0-9]{25}" label="Depot"\/>/);
  assert.match(text, /<polygon points="5\.1,52 5\.2,52 5\.15,52\.1" uri="urn:area:1"\/>/);
  assert.deepEqual(await checks({ text }), []);
});

test('an attribute is set and removed in place, and an element removed with its line', () => {
  const labelled = present(
    run('set_attribute', SMALL, { element: 'urn:unit:1', name: 'label', value: 'HQ North' }).document,
    "run('set_attribute', SMALL, { element: 'urn:unit:1', name: 'l...",
  );
  assert.equal(labelled, SMALL.replace('label="HQ 1"', 'label="HQ North"'));
  const gone = present(
    run('remove_element', SMALL, { element: 'urn:line:1' }).document,
    "run('remove_element', SMALL, { element: 'urn:line:1' }).document",
  );
  assert.equal(gone, SMALL.replace(/ {2}<polyline[^\n]*\n/, ''));
});

test('what is asked wrongly is refused in words', () => {
  assert.throws(() => run('remove_element', SMALL, { element: 'urn:none' }), /No element has the key "urn:none"/);
  assert.throws(() => run('add_point', SMALL, { at: { longitude: 200, latitude: 0 } }), /longitude is a number/);
  assert.throws(
    () => run('set_attribute', SMALL, { element: 'urn:unit:1', name: 'symbol', value: 'tank' }),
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
    present(
      run('add_point', SMALL, { at, symbol: 'app6b:SFGPUCI----D---' }).document,
      "run('add_point', SMALL, { at, symbol: 'app6b:SFGPUCI----D...",
    ),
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
    () =>
      run('set_attribute', SMALL, { element: 'urn:unit:1', name: 'symbol', value: 'app6b:SFGPUCI----D---' }, numeric),
    /The symbol set of this document is APP-6D/,
  );
});

test('a modifier is set as a field of its own, typed as what it holds, and removed', () => {
  const named = present(
    run('set_modifier', SMALL, { element: 'urn:unit:1', modifier: 'T', value: '1-11' }).document,
    "run('set_modifier', SMALL, { element: 'urn:unit:1', modifier:...",
  );
  assert.match(named, /modifiers="[^"]*T:1-11/);
  const fast = present(
    run('set_modifier', named, { element: 'urn:unit:1', modifier: 'Z', value: '30' }).document,
    "run('set_modifier', named, { element: 'urn:unit:1', modifier:...",
  );
  assert.match(fast, /T:1-11;Z:30|Z:30;T:1-11|T:1-11[^"]*Z:30/);
  assert.throws(
    () => run('set_modifier', fast, { element: 'urn:unit:1', modifier: 'Q', value: '400' }),
    /Course is a number from 0 to 360/,
  );
  assert.throws(
    () => run('set_modifier', fast, { element: 'urn:unit:1', modifier: 'W', value: 'tomorrow' }),
    /date-time group/,
  );
  assert.throws(
    () => run('set_modifier', fast, { element: 'urn:unit:1', modifier: 'ZZ', value: '1' }),
    /modifier is one of/,
  );
  const timed = present(
    run('set_modifier', fast, { element: 'urn:unit:1', modifier: 'W', value: '151200ZDEC2026' }).document,
    "run('set_modifier', fast, { element: 'urn:unit:1', modifier: ...",
  );
  assert.match(timed, /W:151200ZDEC2026/);
  const cleared = present(
    run('set_modifier', timed, { element: 'urn:unit:1', modifier: 'Z' }).document,
    "run('set_modifier', timed, { element: 'urn:unit:1', modifier:...",
  );
  assert.doesNotMatch(cleared, /Z:30/);
});

test('a circle, a rect, an arcband and a corridor are added by their measures in metres as valid NVG', async () => {
  let text = SMALL;
  for (const args of [
    { type: 'circle', centre: { longitude: 5.1, latitude: 52 }, r: 800, symbol: 'app6b:GFFPACSC-------' },
    { type: 'rect', centre: { longitude: 5.2, latitude: 52 }, rx: 600, ry: 300, symbol: 'app6b:GFFPACSR-------' },
    {
      type: 'arcband',
      centre: { longitude: 5.3, latitude: 52 },
      maxr: 2000,
      startangle: 30,
      endangle: 120,
      symbol: 'app6b:GFFPAXS--------',
    },
    {
      type: 'corridor',
      places: [
        { longitude: 5, latitude: 52 },
        { longitude: 5.2, latitude: 52.1 },
      ],
      width: 500,
      symbol: 'app6b:GFGPALC--------',
    },
  ]) {
    text = present(run('add_measured_shape', text, args).document, "run('add_measured_shape', text, args).document");
  }
  assert.match(
    text,
    /<circle cx="5\.1" cy="52" r="800" uri="urn:plicea:[a-z0-9]{25}" symbol="app6b:GFFPACSC-------"\/>/,
  );
  assert.match(text, /<rect cx="5\.2" cy="52" rx="600" ry="300" rotation="0" /);
  assert.match(text, /<arcband cx="5\.3" cy="52" minr="0" maxr="2000" startangle="30" endangle="120" /);
  assert.match(text, /<corridor points="5,52 5\.2,52\.1" width="500" /);
  assert.deepEqual(
    (await checked({ text, keys: { symbolSet: 'app6b' } })).filter(one => one.severity === 'error'),
    [],
  );
  assert.throws(
    () => run('add_measured_shape', SMALL, { type: 'circle', centre: { longitude: 5, latitude: 52 } }),
    /r of a circle is a number more than 0/,
  );
  assert.throws(
    () => run('add_measured_shape', SMALL, { type: 'square', centre: { longitude: 5, latitude: 52 }, r: 4 }),
    /type is one of circle, ellipse, rect, arcband, corridor/,
  );
});

test('an element is moved, reshaped and resized as on the map, and the rest of the file stays as it was', async () => {
  const at = (longitude: number, latitude: number) => ({ longitude, latitude });
  const after = (name: string, text: string, args: Record<string, unknown>) =>
    present(run(name, text, args).document, name);
  const moved = after('move_element', SMALL, { element: 'urn:line:1', to: at(5.3, 52.1) });
  assert.equal(moved, SMALL.replace('5.1,52.0 5.2,52.05', '5.3,52.1 5.4,52.15'));
  const point = after('move_element', SMALL, { element: 'urn:unit:1', to: at(5, 52) });
  assert.match(point, /<point uri="urn:unit:1" x="5" y="52" label/);
  const bent = after('set_places', SMALL, { element: 'urn:line:1', places: [at(5.25, 52.1)], at: 2 });
  assert.match(bent, /points="5\.1,52(\.0)? 5\.25,52\.1"/);
  const longer = after('set_places', SMALL, { element: 'urn:line:1', places: [at(1, 2), at(3, 4), at(5, 6)] });
  assert.match(longer, /points="1,2 3,4 5,6"/);

  const circle = after('add_measured_shape', SMALL, { type: 'circle', centre: at(5, 52), r: 500, uri: 'urn:c' });
  const wider = after('set_measures', circle, { element: 'urn:c', r: 1200 });
  assert.match(wider, /r="1200"/);
  assert.match(describe(wider), /urn:c: circle.*r 1200/);
  assert.deepEqual(await checks({ text: wider }), []);

  assert.throws(() => run('set_measures', circle, { element: 'urn:c', width: 3 }), /has the measures: r\./);
  assert.throws(() => run('set_measures', circle, { element: 'urn:c', r: 0 }), /more than 0/);
  assert.throws(() => run('set_places', circle, { element: 'urn:c', places: [at(1, 1)] }), /goes through no places/);
  assert.throws(() => run('set_places', SMALL, { element: 'urn:line:1', places: [at(1, 1)] }), /at least 2 places/);
  assert.throws(() => run('move_element', SMALL, { element: 'urn:line:1', to: at(179.95, 52) }), /beyond the edge/);
});
