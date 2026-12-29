import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FindingChecks } from '../../../../../core/platform/service/statement';
import { checks } from '../service/checks/checks';

const FILES = new Map([['style.css', 'p {}']]);
const besides: Pick<Parameters<FindingChecks>[0], 'beside' | 'besideBytes'> = {
  beside: path => Promise.resolve(FILES.get(path)),
  besideBytes: () => Promise.resolve(undefined),
};
const found = async (text: string): Promise<string[]> =>
  (await checks({ text, ...besides })).map(one => (typeof one === 'string' ? one : `${one.line ?? 0}: ${one.message}`));

test('an id that is there twice, a link to none and a file the project does not have are said, each on its line', async () => {
  assert.deepEqual(
    await found(
      [
        '<link rel="stylesheet" href="style.css">',
        '<h1 id="one">One</h1>',
        '<h2 id="one">Two</h2>',
        '<a href="#one">up</a> <a href="#three">on</a>',
        '<img src="map.png">',
      ].join('\n'),
    ),
    [
      '3: the id "one" is on another element too, and a link leads to the first alone',
      '4: it links to "#three", and no element of the page has that id',
      '5: <img> leads to map.png, which is not in the project',
    ],
  );
});

test('a page whose links lead somewhere has nothing wrong in it', async () => {
  assert.deepEqual(
    await found(
      '<a name="old"></a><p id="top">a</p><a href="#old">b</a><a href="#">c</a><img src="data:image/png;base64,AA">',
    ),
    [],
  );
});
