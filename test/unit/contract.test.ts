/* The contract tests (research R20): the expectations of test/unit/contract/ held against the program on a clone of
   the Atlas example, with the git of the computer. contract-examples.test.ts holds the same expectations against the
   program's service on the examples, with the browser's git (etalii.adp spec 109, T036). */
// tag: real git
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fromBinary } from '@bufbuild/protobuf';
import type { Event } from '../../src/core/storage/gen/adp/storage/v1/envelope_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import {
  SolutionChangesSchema,
  type Item as Sent,
  type SolutionChanges,
} from '../../src/core/storage/gen/adp/storage/v1/solution_pb';
import { contentContract } from './contract/content';
import { solutionContract, type Subject } from './contract/solution';
import { cloneOfExample } from './on-disk';
import { account, program, SILENT } from './program';
import { hierarchy, soon } from './support';

const toldOf = (events: Event[]): (() => Promise<Array<SolutionChanges & { revision: number }>>) => {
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

/* the program on a clone of the Atlas example: somebody else changes the files, as in an editor or a terminal */
async function onDisk(): Promise<Subject> {
  const { folder } = await cloneOfExample('atlas-platform');
  /* the test says itself what changed, so that it is told of a change once: watching has tests of its own */
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  const projectId = present((await page.wire.call(Projects.method.add, { folder })).project, 'its project').id;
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
      const item = present(
        (await everything()).find(one => one.id === itemId),
        'the value',
      );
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
      /* put in its place whole: a file written where it is is empty for a moment, and the program, which may read it
         just then for the other page, tells of an item without its name */
      const beside = `${folder}.new`;
      await writeFile(beside, changed);
      await rename(beside, file);
      await workspace.opened.changed(projectId, [path.split('\\').join('/')]);
    },
    close: () => {
      page.wire.close();
      workspace.opened.close();
    },
  };
}

for (const [says, check] of [...solutionContract(onDisk), ...contentContract(onDisk)]) {
  test(`the program on a clone: ${says}`, check);
}
