/* What the NVG tool reads of a file (etalii.adp spec 117, FR-006, FR-012): every element of NVG 2.0 with its key,
   places, measures, symbol, modifiers and time, each with where its text is; what NVG does not draw left as text; and a
   text that is not well-formed is a fault at its line and column. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { allOf, readNvg } from '../format/read-nvg';
import { NVG_NAMESPACE } from '../format/read';
import { present } from '../../../../../core/platform/present';

const EVERY = readFileSync('src/tools/adp-users/data-gis-nvg/0.0.1/tests/fixtures/every-element.nvg', 'utf8');

test('every element of NVG 2.0 is read in the order of the file, a group with its parts, and nothing of what NVG does not draw', () => {
  const document = readNvg(EVERY);
  assert.equal(document.fault, undefined);
  assert.equal(document.version, '2.0.2');
  assert.equal(document.namespace, NVG_NAMESPACE);
  assert.deepEqual(
    allOf(document.elements).map(element => `${element.type} ${element.key}`),
    [
      'point urn:unit:1',
      'multipoint @2',
      'polyline @3',
      'polygon urn:area:1',
      'circle @5',
      'ellipse @6',
      'rect @7',
      'arc @8',
      'arcband @9',
      'corridor @10',
      'orbit @11',
      'arrow @12',
      'text @13',
      'g urn:group:1',
      'point @14.1',
      'composite @14.2',
      'circle @14.2.1',
      'point @14.2.2',
      'content-item urn:item:1',
    ],
  );
});

test('an element says its places, measures, symbol, modifiers, style, label and time as written', () => {
  const all = allOf(readNvg(EVERY).elements);
  const of = (key: string) =>
    present(
      all.find(element => element.key === key),
      'all.find(element => element.key === key)',
    );
  const unit = of('urn:unit:1');
  assert.deepEqual(unit.places, [[5.12, 52.09]]);
  assert.equal(unit.label, 'HQ');
  assert.deepEqual(unit.symbol, { scheme: 'app6d', code: '10031000001211000000' });
  assert.deepEqual(unit.modifiers, { T: 'Alpha', W: '1200Z' });
  assert.deepEqual(unit.time, { stamp: '2026-12-14T12:00:00Z' });
  assert.deepEqual(of('@3').places, [
    [5, 52],
    [5.5, 52.5],
    [6, 52],
  ]);
  assert.equal(of('urn:area:1').style, 'fill:#ff0000;stroke-width:2');
  assert.deepEqual(of('@6').measures, { rx: 2000, ry: 1000, rotation: 30 });
  assert.deepEqual(of('@9').measures, { minr: 1000, maxr: 3000, startangle: 45, endangle: 135 });
  assert.deepEqual(of('@10').measures, { width: 800 });
  assert.equal(of('@13').content, 'Crossing & ford');
  assert.deepEqual(of('@14.2.2').time, { begin: '2026-12-14T00:00:00Z', end: '2026-12-15T00:00:00Z' });
  /* NVG's own unknown:unknown is no symbol */
  assert.equal(of('urn:item:1').symbol, undefined);
});

test('the span of an element is its whole text, and its attributes say where their values are', () => {
  const document = readNvg(EVERY);
  const unit = present(document.elements[0], 'document.elements[0]');
  assert.match(EVERY.slice(unit.span.start, unit.span.end), /^<point uri="urn:unit:1"[\s\S]*<\/point>$/);
  assert.equal(unit.line, 5);
  assert.equal(unit.column, 3);
  const label = present(
    unit.attributes.find(one => one.name === 'label'),
    "unit.attributes.find(one => one.name === 'label')",
  );
  assert.equal(EVERY.slice(label.valueSpan.start, label.valueSpan.end), 'HQ');
  assert.equal(EVERY.slice(label.span.start, label.span.end), 'label="HQ"');
  const multipoint = present(document.elements[1], 'document.elements[1]');
  assert.equal(EVERY.slice(multipoint.span.start, multipoint.span.end).endsWith('/>'), true);
  /* the root's end tag, where an element is added */
  assert.equal(
    EVERY.slice(
      present(present(document.root, 'document.root').close, "present(document.root, 'document.root').close").start,
      present(present(document.root, 'document.root').close, "present(document.root, 'document.root').close").end,
    ),
    '</nvg>',
  );
});

test('a text that is not well-formed is a fault at its line and column, with what was read before it', () => {
  const broken =
    '<nvg xmlns="https://tide.act.nato.int/schemas/2012/10/nvg" version="2.0.2">\n  <point x="1" y="2"/>\n  <polyline points="1,2 3,4">\n</nvg>\n';
  const document = readNvg(broken);
  assert.equal(document.fault?.line, 4);
  assert.match(document.fault.message, /closing tag|close tag/i);
  assert.deepEqual(
    document.elements.map(element => element.type),
    ['point'],
  );
  /* a root that is not NVG's, and a file that holds nothing */
  assert.match(readNvg('<kml/>').fault?.message ?? '', /root element is kml/);
  assert.ok(readNvg('').fault);
});
