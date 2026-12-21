/* Reload of Settings > Tools is answered once the program built the tools of a clone again and gave every project its
   versions anew, which takes up to a minute (npm run application): its call waits that long, where every other call
   gives up after a few seconds. It gave up after eight, so the button stopped saying it worked, Problems said it
   could not be done, and the tool taken out still showed until the program was done (Peter, 2026-12-21). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RELOAD_LIMIT_MS, LayersStore } from '../../src/core/storage/stores/layers';
import { Layers } from '../../src/core/storage/gen/adp/storage/v1/layers_pb';

test('Reload waits as long as building the tools of a clone again takes', async () => {
  const limits: Array<{ method: string; limitMs: number | undefined }> = [];
  const link = {
    of:
      (_projectId: string, _reading = false, limitMs?: number) =>
      (method: { name: string }) => {
        limits.push({ method: method.name, limitMs });
        return Promise.resolve({});
      },
    snapshots: () => () => Promise.resolve(),
  };
  const store = new LayersStore(link as never, 'project');
  await store.reloadTools();
  assert.deepEqual(limits, [{ method: Layers.method.reloadTools.name, limitMs: RELOAD_LIMIT_MS }]);
  assert.ok(RELOAD_LIMIT_MS >= 5 * 60_000);
});
