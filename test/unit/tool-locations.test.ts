/* "Tool locations" of Settings > Tools (src/core/client/portal/ide/app/tool-locations.ts): one list of the folders and the
   git repositories tools are found in, kept as the two settings they were before it. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listOf, LOCATION_COLUMNS, placesOf } from '../../src/core/client/portal/ide/app/tool-locations';
import { TOOL_FOLDERS, TOOL_REPOSITORIES } from '../../src/core/storage/rules';

const held = {
  [TOOL_FOLDERS]: '/home/me/tools\n\n  C:\\tools ',
  [TOOL_REPOSITORIES]: 'https://github.com/me/tools',
};
const shown = (list: string): Array<[string, string]> =>
  (JSON.parse(list) as Array<{ kind: string; place: string }>).map(one => [one.kind, one.place]);

test('the places the two settings held before are the entries of the list, and the list sets them as they were', () => {
  const list = listOf(held);
  assert.deepEqual(shown(list), [
    ['folder', '/home/me/tools'],
    ['folder', 'C:\\tools'],
    ['repository', 'https://github.com/me/tools'],
  ]);
  assert.deepEqual(placesOf(list), {
    [TOOL_FOLDERS]: '/home/me/tools\nC:\\tools',
    [TOOL_REPOSITORIES]: 'https://github.com/me/tools',
  });
  assert.equal(listOf({ [TOOL_FOLDERS]: '', [TOOL_REPOSITORIES]: '\n' }), '[]');
});

test('an entry without a place is a folder that sets nothing, and stays in the list while it is typed', () => {
  const changing = JSON.stringify([...(JSON.parse(listOf(held)) as unknown[]), { id: 'new1' }]);
  assert.deepEqual(placesOf(changing), placesOf(listOf(held)));
  assert.equal(listOf(held, changing), changing);
  /* once the settings hold something else, as those of another level, the list is what they hold */
  assert.deepEqual(shown(listOf({ ...held, [TOOL_FOLDERS]: '/other' }, changing)), [
    ['folder', '/other'],
    ['repository', 'https://github.com/me/tools'],
  ]);
});

test('a location is refused as the kind it is said to be', () => {
  const place = present(
    LOCATION_COLUMNS.find(one => one.key === 'place'),
    'the one asked of LOCATION_COLUMNS',
  );
  assert.equal(place.refused?.('/home/me/tools', { kind: 'folder' }), undefined);
  assert.equal(place.refused?.('https://github.com/me/tools', { kind: 'repository' }), undefined);
  assert.match(place.refused?.('tools', {}) ?? '', /no whole path of a folder/);
  assert.match(place.refused?.('/home/me/tools', { kind: 'repository' }) ?? '', /no address/);
  assert.match(place.refused?.('https://me:key@github.com/me/tools', { kind: 'repository' }) ?? '', /password/);
});
