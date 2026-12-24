/* A program whose sets hold no tool that answers Git, as when the git-storage tool's folder is removed, still answers
   it (etalii.adp spec 113, research R6, FR-024): the state of a project says that git is not part of the program, which
   the page shows as it shows a git that is not installed, and every other call of Git is refused with those words. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { create, toBinary, fromBinary } from '@bufbuild/protobuf';
import { methodName as name, Refused } from '../../src/core/storage/backend';
import { CommitRequestSchema, Git, GitSnapshotSchema } from '../../src/core/storage/gen/adp/storage/v1/git_pb';
import { ProjectRefSchema } from '../../src/core/storage/gen/adp/storage/v1/common_pb';
import { Server } from '../../src/core/service/common/core';
import { NO_GIT, serveNoGit } from '../../src/core/service/workspace/no-git';

test('without a tool that answers Git, the state of a project says git is not part of the program', async () => {
  const server = new Server();
  serveNoGit(server);
  const answer = await server.handle(
    name(Git.method.read),
    toBinary(ProjectRefSchema, create(ProjectRefSchema, { projectId: 'p' })),
    'a',
  );
  const snapshot = fromBinary(GitSnapshotSchema, answer);
  assert.equal(snapshot.gitMissing, NO_GIT);
  assert.equal(snapshot.changelists.filter(one => one.active).length, 1, 'one changelist, and it is active');
});

test('without a tool that answers Git, every other call of Git is refused in the same words', async () => {
  const server = new Server();
  serveNoGit(server);
  await assert.rejects(
    server.handle(
      name(Git.method.commit),
      toBinary(CommitRequestSchema, create(CommitRequestSchema, { projectId: 'p' })),
      'b',
    ),
    (error: unknown) => error instanceof Refused && error.message === NO_GIT,
  );
  for (const method of Object.values(Git.method)) {
    assert.ok(server.answers(method), `${method.name} is answered`);
  }
});
