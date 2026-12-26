/* The ways this page offers of running a notebook (client/public.ts, etalii.adp spec 123, FR-037 and FR-041): Python
   in the page is the one way and the one kernel of it, and a kernel of a way the page does not offer is refused as a
   failed start, which the editor reports in Problems, rather than as a throw where the start is asked. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pageWays } from '../client/public';
import { PAGE_PYTHON, type KernelSpec } from '../kernel';

const notebook = { folder: '', files: {} };

test('the page offers Python in the page, and no kernel of another way', async () => {
  assert.deepEqual(pageWays.offered(), ['page']);
  assert.deepEqual(await pageWays.specs('page'), [PAGE_PYTHON]);
  assert.deepEqual(await pageWays.specs('local'), []);
});

test('a kernel of another way fails to start, and says which', async () => {
  const elsewhere: KernelSpec = { ...PAGE_PYTHON, way: 'local', display: 'Python 3 (on this computer)' };
  let started: Promise<unknown> | undefined;
  assert.doesNotThrow(() => {
    started = pageWays.start(elsewhere, notebook);
  });
  assert.ok(started);
  await assert.rejects(started, /Python 3 \(on this computer\) runs in a way this page does not offer/);
});
