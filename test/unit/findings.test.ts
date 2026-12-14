/* What a tool's check found with how bad it is and where (etalii.adp spec 117, FR-011 to FR-013): a finding that is an
   error is an error in Problems, with its line and column; a sentence alone stays a warning of no place; and the text
   of the file opens at that line and column. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DiskProject } from '../../src/core/service/workspace/project';
import { problemsOf } from '../../src/core/service/workspace/stores/status';
import { Severity } from '../../src/core/storage/gen/adp/storage/v1/status_pb';
import { offsetOf, showTextAt, textPlaceOf } from '../../src/core/client/common/ide/text-place';

/* a project as far as its warnings go: what the checks found, in the file of one element */
function projectWith(messages: readonly unknown[]): DiskProject {
  const disk = Object.create(DiskProject.prototype) as DiskProject;
  const root = { id: 'root0000' };
  const item = { id: 'item0000' };
  Object.assign(disk, {
    lacking: [],
    notices: [],
    found: new Map([['map/area.nvg', { itemId: item.id, messages }]]),
    byId: new Map([
      [root.id, root],
      [item.id, item],
    ]),
    root,
    errors: () => [],
  });
  return disk;
}

test('a finding that is an error is an error of Problems at its line and column, and a sentence stays a warning of no place', () => {
  const disk = projectWith([
    { message: 'Element "point" is not expected here.', severity: 'error', line: 3, column: 7 },
    { message: 'The symbol code is not one mil-sym can draw.', severity: 'warning', line: 5 },
    'The document names no version.',
  ]);
  assert.deepEqual(
    problemsOf(disk).map(one => [one.severity, one.message, one.line, one.column, one.itemId, one.action?.path]),
    [
      [Severity.ERROR, 'Element "point" is not expected here.', 3, 7, 'item0000', 'map/area.nvg'],
      [Severity.WARNING, 'The symbol code is not one mil-sym can draw.', 5, 0, 'item0000', 'map/area.nvg'],
      [Severity.WARNING, 'The document names no version.', undefined, undefined, 'item0000', 'map/area.nvg'],
    ],
  );
});

test('the text of an item is shown once at the place Problems asked for, by its line and column from 1', () => {
  const text = 'first\nsecond line\nthird';
  assert.equal(offsetOf(text, { line: 1 }), 0);
  assert.equal(offsetOf(text, { line: 2, column: 3 }), 8);
  /* a column past the end of its line is the end of that line, and a line past the end is the end of the text */
  assert.equal(offsetOf(text, { line: 2, column: 99 }), 17);
  assert.equal(offsetOf(text, { line: 9 }), text.length);
  showTextAt('item0000', { line: 2, column: 3 });
  assert.deepEqual(textPlaceOf('item0000'), { line: 2, column: 3 });
  assert.equal(textPlaceOf('item0000'), undefined);
});
