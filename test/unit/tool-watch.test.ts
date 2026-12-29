/* The folders tools are found in are watched (src/core/service/workspace/tools/tool-loading.ts, watchPlaces): a tool Plicea
   does not come with whose package is put in one while the program runs is added a moment later, to every project and
   to the catalogue, and is taken away again when its package is; nobody restarts the program or asks for it. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { packageTool } from '../../scripts/tool-package.mjs';
import { provideTools, userTools } from '../../src/core/loader/set';
import { GIVEN, USER_STATEMENTS } from '../../src/core/service/workspace/tools/tools-given';
import { ProjectTools } from '../../src/core/service/workspace/tools/tool-loading';
import { catalogue } from '../../src/core/service/catalogue';

const TOOL = join('test', 'support', 'tools', 'test-note');
const until = async (what: string, holds: () => boolean): Promise<void> => {
  for (let tries = 0; tries < 200 && !holds(); tries++) {
    await new Promise(done => setTimeout(done, 50));
  }
  assert.ok(holds(), what);
};

test('a package put in a watched folder while the program runs adds its tool, and taking it out takes the tool away', async () => {
  const home = await mkdtemp(join(tmpdir(), 'tool-watch-'));
  let tools: ProjectTools | undefined;
  try {
    const folders = { data: join(home, 'data'), settings: join(home, 'settings') };
    await mkdir(folders.settings, { recursive: true });
    await mkdir(folders.data, { recursive: true });
    const places = join(home, 'packages');
    await mkdir(places);
    /* the package is made beside the place, and put in it as a whole, as a copy or a checkout does */
    const made = await packageTool(TOOL, '0.2.0', join(home, 'made'));
    await writeFile(join(folders.settings, 'host-settings.yaml'), `toolLocations.folders: ${JSON.stringify(places)}\n`);
    const project = join(home, 'project');
    await mkdir(project);
    const told: string[] = [];
    let changed = 0;
    tools = new ProjectTools(
      { folders, tools: GIVEN, statements: USER_STATEMENTS },
      id => told.push(id),
      () => changed++,
    );
    await tools.start();
    await tools.follow('project', project);
    const has = () => userTools().kinds.some(kind => kind.name === 'test-note');
    const runs = () =>
      present(tools, 'tools')
        .versionsOf('project')
        .some(one => one.tool === 'test-note' && one.loaded);
    assert.equal(has(), false);
    assert.equal(runs(), false);

    told.length = 0;
    await cp(made, join(places, 'test-note'), { recursive: true });
    await until('the tool is added once its package is in the folder', () => has() && runs());
    assert.ok(catalogue().kinds.some(kind => kind.name === 'test-note'));
    assert.ok(tools.within('project', () => userTools().forms['adp/test-note']));
    assert.ok(told.includes('project'), 'the pages of the project are told');
    assert.equal(changed, 1);
    assert.deepEqual(
      tools.registered().map(one => one.tool),
      ['test-note'],
    );

    await rm(join(places, 'test-note'), { recursive: true });
    await until('the tool is taken away once its package is gone', () => !has() && !runs());
    assert.equal(changed, 2);
    assert.deepEqual(tools.registered(), []);
    assert.equal(tools.fileOf(`plicea-tools/${encodeURIComponent('test-note@0.2.0')}/tool.json`), undefined);
    assert.deepEqual(
      tools.problemsOf('project').filter(one => one.error),
      [],
    );
  } finally {
    tools?.close();
    provideTools(GIVEN);
    await rm(home, { recursive: true, force: true });
  }
});
