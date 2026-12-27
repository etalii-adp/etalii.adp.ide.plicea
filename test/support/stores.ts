/* The stores of a page on the example's service, for the tests that work through them: the shared tests and those
   of the tools whose documents the examples hold (src/tools/<set>/<tool>/tests/). Every service a test starts is
   closed after its file. */
import assert from 'node:assert/strict';
import { after } from 'node:test';
import type { ProjectStorage, Storage } from '../../src/core/storage';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gitIn } from '../unit/on-disk';
import { exampleServer, opened, soon } from '../unit/support';
import { writeTestNote } from './tools/test-note/0.0.1/disk/disk';

export type Server = Awaited<ReturnType<typeof exampleServer>>;
/* a service of its own for a test, as a change of one is not another's */
const servers: Server[] = [];
/* A fresh example server, closed after the tests. */
export async function fresh(start: 'examples' | 'nothing' = 'examples'): Promise<Server> {
  const server = await exampleServer(start);
  servers.push(server);
  return server;
}
after(async () => {
  for (const server of servers) {
    await server.close();
  }
});
/* what the program tells by itself, of git and of what it validates, arrives a moment after the call that caused it;
   up to half a minute, as a test runs beside others that each start a service of their own: on a runner of GitHub's,
   where a whole test here takes 10 to 30 seconds, git's answer once took longer than ten */
export async function until(holds: () => boolean, what: string): Promise<void> {
  const by = Date.now() + 30_000;
  while (!holds() && Date.now() < by) {
    await soon();
  }
  assert.ok(holds(), what);
}
/* a page of a service: its storage, the project that opens, and how often it was told of a change it did not make */
export async function page(
  given?: Server,
): Promise<{ storage: Storage; project: ProjectStorage; told: () => number; server: Server }> {
  const server = given ?? (await fresh());
  const { storage, told } = await server.storage('icons');
  const project = await opened(storage, storage.projects.lastOpenedId);
  /* what git says of the project is read once it is open */
  await until(() => project.git.commits.length > 0 && project.git.refs.length > 0, 'git said nothing of the project');
  return { storage, project, told, server };
}

/* a test note (test/support/tools/) in the Pipelines of the example, committed: a document that is an .adp of its own
   and no tool of Plicea's */
export const NOTES = 'atlas-platform/ingestion/pipelines/readings.adp';
const NOTES_ID = '0t3s7n0t3r3ad1ngs00000000';
/* A fresh example server with notes on a level of the Atlas example. */
export async function withNotes(): Promise<Server> {
  const server = await fresh();
  /* the examples' repository is there once a page asked for the projects */
  await server.storage();
  const examples = join(server.repository, 'examples');
  const level = join(examples, 'atlas-platform/ingestion/pipelines/.adp');
  const text = await readFile(level, 'utf8');
  await writeFile(
    level,
    text.replace(/^accepts: \[(.*)\]$/m, 'accepts: [$1, adp/test-note]') +
      `  - { id: ${NOTES_ID}, file: readings.adp }\n`,
  );
  await writeFile(
    join(examples, NOTES),
    writeTestNote(
      { header: [], id: NOTES_ID, name: 'Readings', kind: 'adp/test-note@0.0.1' },
      { objects: ['meterId', 'readAt', 'kWh', 'quality'].map((text, at) => ({ id: `n${at}`, text })) },
    ),
  );
  const git = gitIn(server.repository);
  git('add', '-A');
  git('commit', '--quiet', '-m', 'Readings, a test note');
  return server;
}
