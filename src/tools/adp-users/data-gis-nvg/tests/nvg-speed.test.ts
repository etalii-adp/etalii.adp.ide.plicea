/* The findings of a file of 1,000 elements are there within a second of a change (etalii.adp spec 117, SC-002, T028):
   the check of the service, which runs whenever the file is another, takes well under that for such a file, valid or
   broken, once the schema of its version was read the first time. */
// tag: timing
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checks } from '../service/checks/checks';

const elements = (count: number, broken = -1): string =>
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<nvg xmlns="https://tide.act.nato.int/schemas/2012/10/nvg" version="2.0.2">',
    ...Array.from({ length: count }, (_, at) =>
      at % 2
        ? `  <polyline uri="urn:line:${at}" points="5.${at % 90},52.0 5.${at % 90},52.1" label="Line ${at}"/>`
        : `  <point uri="urn:unit:${at}" x="${at === broken ? 'east' : `5.${at % 90}`}" y="52.${at % 90}" label="Unit ${at}" symbol="app6d:10031000001211000000"/>`,
    ),
    '</nvg>',
  ].join('\n');

test('a file of 1,000 elements is checked within a second, after a change as at first', async () => {
  await checks({ text: elements(10) });
  const valid = elements(1000);
  let started = performance.now();
  assert.deepEqual(await checks({ text: valid }), []);
  const first = performance.now() - started;
  started = performance.now();
  const found = await checks({ text: elements(1000, 500) });
  const changed = performance.now() - started;
  assert.deepEqual(
    found.map(one => [one.severity, one.line]),
    [['error', 503]],
  );
  assert.ok(first < 1000, `checked in ${Math.round(first)} ms`);
  assert.ok(changed < 1000, `checked again in ${Math.round(changed)} ms`);
});
