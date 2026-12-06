/* The contract tests (research R20): the same expectations held against the storage in the page and against the
   program on a clone of the Atlas example, and the two compared with each other. */
// tag: real git
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fromBinary } from '@bufbuild/protobuf';
import { example } from '../../src/storage/backends/_example';
import { InPage } from '../../src/storage/backends/common/in-page';
import { makeWorld } from '../../src/storage/backends/common/server';
import type { Event } from '../../src/storage/gen/adp/storage/v1/envelope_pb';
import { Projects } from '../../src/storage/gen/adp/storage/v1/projects_pb';
import {
  Solution,
  SolutionChangesSchema,
  type Item as Sent,
  type SolutionChanges,
} from '../../src/storage/gen/adp/storage/v1/solution_pb';
import { contentContract } from './contract/content';
import { solutionContract, type Subject } from './contract/solution';
import { cloneOfExample } from './on-disk';
import { account, program, SILENT } from './program';
import { hierarchy, soon } from './support';

const toldOf = (events: Event[]): (() => Promise<(SolutionChanges & { revision: number })[]>) => {
  let read = 0;
  return async () => {
    await soon();
    const told = events
      .slice(read)
      .filter(event => event.store === 'Solution')
      .map(event => ({ ...fromBinary(SolutionChangesSchema, event.changes), revision: event.revision }));
    read = events.length;
    return told;
  };
};

/* the storage in the page, with the project that opens: somebody else is a second connection to the same world */
async function inPage(): Promise<Subject> {
  const world = makeWorld(example);
  const backend = new InPage('memory', world);
  const other = new InPage('memory', world);
  const events: Event[] = [];
  backend.watch(event => events.push(event));
  const projectId = (await backend.call(Projects.method.read, {})).lastOpenedId;
  await backend.call(Projects.method.open, { projectId });
  return {
    call: (method, request, options) => backend.call(method, request, options),
    projectId,
    told: toldOf(events),
    everything: async () => (await hierarchy(new InPage('memory', world), projectId)).items,
    rename: async (itemId, name) => {
      await other.call(Solution.method.rename, { projectId, itemId, name });
    },
    close: () => undefined,
  };
}

/* the program on a clone of the Atlas example: somebody else changes the files, as in an editor or a terminal */
async function onDisk(): Promise<Subject> {
  const { folder } = await cloneOfExample('atlas-platform');
  /* the test says itself what changed, so that it is told of a change once: watching has tests of its own */
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  const projectId = (await page.wire.call(Projects.method.add, { folder })).project!.id;
  await page.wire.call(Projects.method.open, { projectId });
  const everything = async (): Promise<Sent[]> => {
    const other = await account(workspace, 'Lee Park', `lee${Math.random()}@example.test`);
    await other.wire.call(Projects.method.add, { folder });
    const read = await hierarchy(other.wire, projectId);
    other.wire.close();
    return read.items;
  };
  return {
    call: (method, request, options) => page.wire.call(method, request, options),
    projectId,
    told: toldOf(page.events),
    everything,
    rename: async (itemId, name) => {
      const item = (await everything()).find(one => one.id === itemId)!;
      /* a folder says its name in its own .adp, and a file's name is on its line in the .adp of its folder */
      const folderOf = item.container || !item.path.includes('.') ? item.path : item.path.replace(/\/[^/]+$/, '');
      const path = join(folderOf, '.adp');
      const file = join(folder, path);
      const text = await readFile(file, 'utf8');
      const changed =
        item.path === folderOf
          ? text.replace(/^name: .*$/m, `name: "${name}"`)
          : text.replace(new RegExp(`(id: ${itemId},.*name: )"[^"]*"`), `$1"${name}"`);
      assert.notEqual(changed, text, `${path} does not name ${item.name}`);
      await writeFile(file, changed);
      await workspace.opened.changed(projectId, [path.split('\\').join('/')]);
    },
    close: () => {
      page.wire.close();
      workspace.opened.close();
    },
  };
}

solutionContract('the storage in the page', inPage);
solutionContract('the program on a clone', onDisk);
contentContract('the storage in the page', inPage);
contentContract('the program on a clone', onDisk);

test('the Atlas example read from a clone is the hierarchy the showcase has, but for what a model keeps inside its file and what is under a link', async () => {
  const page = await inPage();
  const disk = await onDisk();
  const shown = await page.everything();
  const read = await disk.everything();
  const onDiskIds = new Set(read.map(item => item.id));
  /* what the showcase shows of the files themselves: not an entity type, which is inside its model's file, and not
     what a link leads to, which is read from the folder it names */
  const expected = shown.filter(item => item.kind !== 'entity' && !item.fromLink);
  assert.deepEqual(
    read.map(item => item.id),
    expected.map(item => item.id),
    'The items are not the same, or not in the same order.',
  );
  const pageKinds = new Map(shown.map(item => [item.id, item]));
  for (const item of read) {
    const same = pageKinds.get(item.id)!;
    const where = `${item.name} (${item.path})`;
    /* a link shows as a link until it is followed */
    if (same.link) {
      assert.deepEqual(
        [item.kind, item.link?.repository, item.link?.ref, item.link?.root, item.name, item.icon],
        ['link', same.link.repository, same.link.ref, same.link.root, same.name, item.icon],
        where,
      );
      continue;
    }
    const children = same.children.length
      ? same.children
      : shown.filter(one => one.parentId === same.id).map(one => one.id);
    assert.deepEqual(
      {
        name: item.name,
        kind: item.kind,
        icon: item.icon,
        parentId: item.parentId,
        accepts: item.accepts,
        file: item.file,
        files: item.files,
        flows: item.flows.map(flow => [flow.fromId, flow.toId]),
        path: item.path,
        entered: item.entered,
        children: (await disk.everything()).filter(one => one.parentId === item.id).map(one => one.id),
      },
      {
        name: same.name,
        kind: same.kind,
        icon: same.icon,
        parentId: same.parentId,
        /* a kind that is kept inside a model's file is none of a real workspace (research R8) */
        accepts: same.accepts.filter(kind => kind !== 'entity'),
        file: same.file,
        files: same.files,
        flows: same.flows.map(flow => [flow.fromId, flow.toId]),
        path: same.path,
        entered: same.entered,
        children: children.filter(id => onDiskIds.has(id)),
      },
      where,
    );
  }
  assert.ok(read.length > 60);
  page.close();
  disk.close();
});
