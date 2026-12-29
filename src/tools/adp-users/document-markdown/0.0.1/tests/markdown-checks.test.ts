import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FindingChecks } from '../../../../../core/platform/service/statement';
import { checks } from '../service/checks/checks';

const FILES = new Map([['notes/plan of work.md', '# Plan']]);
const besides: Pick<Parameters<FindingChecks>[0], 'beside' | 'besideBytes'> = {
  beside: path => Promise.resolve(FILES.get(path)),
  besideBytes: () => Promise.resolve(undefined),
};
const found = async (text: string): Promise<string[]> =>
  (await checks({ text, ...besides })).map(one => (typeof one === 'string' ? one : `${one.line ?? 0}: ${one.message}`));

test('a picture and a link to a file the project does not have are said, each on its line', async () => {
  assert.deepEqual(
    await found(
      '# One\n\n![Map](pictures/map.png) and [the plan](notes/plan%20of%20work.md#aims)\n\n[gone][it]\n\n[it]: gone.md\n',
    ),
    [
      '3: the picture leads to pictures/map.png, which is not in the project',
      '7: the link leads to gone.md, which is not in the project',
    ],
  );
});

test('an address, a place in the document, a folder and what a code block shows are no files of the project', async () => {
  assert.deepEqual(
    await found(
      '[a](https://example.com/a.png) [b](#two) [c](notes/) [d](mailto:a@example.com)\n\n```\n![x](x.png)\n```\n',
    ),
    [],
  );
  assert.deepEqual(await checks({ text: '![Map](map.png)' }), [], 'nothing is said where files cannot be looked for');
});

test('a text of a megabyte is read in parts, and what is wrong at its end is said on its own line', async () => {
  const part = (at: number): string =>
    `## Part ${at}\n\nWords of part ${at} with [a link](part-${at}/) here.\n\n- one\n- two\n\n---\n\n`;
  const PARTS = 13_000;
  const read = async (parts: number): Promise<{ length: number; took: number }> => {
    const text = Array.from({ length: parts }, (_, at) => part(at)).join('') + '![Map](map.png)\n';
    const began = performance.now();
    assert.deepEqual(await found(text), [
      `${text.split('\n').length - 1}: the picture leads to map.png, which is not in the project`,
    ]);
    return { length: text.length, took: performance.now() - began };
  };
  /* A text read in parts takes about as many times longer as it is longer, and one read whole far more than that. How
     many seconds it takes says little: the same reading took from 11 to 21 of them on the runners of one day. */
  await read(PARTS / 16);
  const quarter = await read(PARTS / 4);
  const whole = await read(PARTS);
  assert.ok(whole.length > 1024 * 1024);
  const longer = whole.took / quarter.took;
  assert.ok(longer < 8, `a text four times as long took ${longer.toFixed(1)} times as long`);
});
