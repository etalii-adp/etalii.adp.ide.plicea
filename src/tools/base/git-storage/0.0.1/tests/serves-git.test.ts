/* git-storage answers every call of Git, so the program's fallback for a program without it answers none (etalii.adp
   spec 113, FR-010, FR-024): the fallback leaves alone what the tool registered. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { methodName } from '../../../../../core/storage/backend';
import { Git } from '../../../../../core/storage/gen/adp/storage/v1/git_pb';
import { Server } from '../../../../../core/service/common/core';
import { serveNoGit } from '../../../../../core/service/workspace/no-git';
import { storeHost } from '../../../../../core/service/workspace/store-host';
import { program } from '../../../../../../test/support/for-tools';
import { serve } from '../service/serve';
import { insideOf } from '../../../../../../test/support/stand-in';

test('git-storage answers every call of Git, and the fallback leaves every one of them to it', async () => {
  const { workspace } = await program();
  const server = new Server();
  serve({ ...storeHost(workspace), server: server });
  const methods = Object.values(Git.method);
  for (const method of methods) {
    assert.ok(server.answers(method), `git-storage answers ${method.name}`);
  }
  const handlers = insideOf<{ handlers: Map<string, unknown> }>(server).handlers;
  const theirs = methods.map(method => handlers.get(methodName(method)));
  serveNoGit(server);
  assert.deepEqual(
    methods.map(method => handlers.get(methodName(method))),
    theirs,
    'the fallback replaced none of them',
  );
});
