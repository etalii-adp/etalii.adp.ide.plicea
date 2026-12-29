/* The lifecycle of a loaded version of a tool (src/core/loader/registry.ts, tool-loading.ts): what a version registered
   is kept, and a version that no project runs any more is unloaded, its own dispose first and then what it registered,
   so that the program serves nothing of it and loads it anew when it is chosen again. */
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { packageTool } from '../../scripts/tool-package.mjs';
import { LoadedRegistry } from '../../src/core/loader/registry';
import { GIVEN, USER_STATEMENTS } from '../../src/core/service/workspace/tools/tools-given';
import { ProjectTools } from '../../src/core/service/workspace/tools/tool-loading';

test('a version is unloaded by its own dispose and then by what takes back what it registered, and a failure is said', async () => {
  const registry = new LoadedRegistry();
  const done: string[] = [];
  const one = (tool: string, fails = false) => ({
    tool,
    version: '1.0.0',
    holds: { kinds: [tool] },
    dispose: () => {
      done.push(`${tool} dispose`);
      if (fails) {
        throw new Error('a timer was gone already');
      }
    },
    takeBack: () => void done.push(`${tool} taken back`),
  });
  assert.deepEqual(await registry.enter('a', one('a')), []);
  assert.deepEqual(await registry.enter('b', one('b', true)), []);
  assert.deepEqual(await registry.enter('c', one('c')), []);
  /* entered again under its key, the one before is unloaded first */
  assert.deepEqual(await registry.enter('a', one('a')), []);
  assert.deepEqual(done.splice(0), ['a dispose', 'a taken back']);
  const failed = await registry.retain(new Set(['c']));
  assert.deepEqual(done, ['b dispose', 'b taken back', 'a dispose', 'a taken back']);
  assert.deepEqual(failed, ['b 1.0.0 was unloaded, but its dispose failed: a timer was gone already']);
  assert.deepEqual([...registry.all().keys()], ['c']);
  assert.deepEqual(await registry.unload('nothing'), []);
});

test('a version no project runs any more is unloaded: disposed, no longer served, and loaded anew when chosen again', async () => {
  const home = await mkdtemp(join(tmpdir(), 'tool-unload-'));
  const counted = globalThis as { toolUnloadTest?: { loaded: number; disposed: number } };
  counted.toolUnloadTest = { loaded: 0, disposed: 0 };
  try {
    const folders = { data: join(home, 'data'), settings: join(home, 'settings') };
    await mkdir(folders.settings, { recursive: true });
    await mkdir(folders.data, { recursive: true });
    const places = join(home, 'packages');
    const made = await packageTool(join('src', 'tools', 'adp-users', 'knowledge-timeline'), '0.6.0', places);
    /* the version says what it does when it goes, as a tool that holds a timer or a watch would */
    const said = JSON.parse(await readFile(join(made, 'tool.json'), 'utf8')) as { service: string };
    await rename(join(made, said.service), join(made, 'inner.js'));
    await writeFile(
      join(made, said.service),
      `import * as inner from './inner.js';
export * from './inner.js';
globalThis.toolUnloadTest.loaded++;
export const service = { ...inner.service, dispose() { globalThis.toolUnloadTest.disposed++; } };
`,
    );
    await writeFile(join(folders.settings, 'host-settings.yaml'), `toolLocations.folders: ${JSON.stringify(places)}\n`);
    const one = join(home, 'one');
    const two = join(home, 'two');
    await mkdir(one);
    await mkdir(two);
    const choose = (folder: string, version: string) =>
      writeFile(join(folder, 'adp-settings.yaml'), `toolVersions.knowledge-timeline: "${version}"\n`);
    await choose(one, '0.6.0');
    await choose(two, '0.6.0');
    const tools = new ProjectTools({ folders, tools: GIVEN, statements: USER_STATEMENTS });
    const served = () => !!tools.fileOf(`plicea-tools/${encodeURIComponent('knowledge-timeline@0.6.0')}/tool.json`);
    await tools.follow('one', one);
    await tools.follow('two', two);
    assert.deepEqual(
      tools.registered().map(each => [each.tool, each.version, each.holds.kinds]),
      [['knowledge-timeline', '0.6.0', ['knowledge-timeline']]],
    );
    assert.ok(served());
    assert.deepEqual(counted.toolUnloadTest, { loaded: 1, disposed: 0 });

    /* one project goes back to the version Plicea comes with: the other still runs the loaded one */
    await choose(one, '0.0.1');
    await tools.follow('one', one);
    assert.equal(tools.registered().length, 1);
    assert.deepEqual(counted.toolUnloadTest, { loaded: 1, disposed: 0 });
    /* and once that one is closed, nothing runs it: it is unloaded */
    await tools.forget('two');
    assert.deepEqual(tools.registered(), []);
    assert.deepEqual(counted.toolUnloadTest, { loaded: 1, disposed: 1 });
    assert.equal(served(), false);
    assert.deepEqual(tools.problemsOf('one'), []);

    /* chosen again, it is found and entered again */
    await choose(one, '0.6.0');
    await tools.follow('one', one);
    assert.equal(tools.registered().length, 1);
    assert.ok(served());
    assert.ok(
      tools
        .versionsOf('one')
        .some(each => each.tool === 'knowledge-timeline' && each.version === '0.6.0' && each.loaded),
    );
    /* a package that changed at the same version is another: Reload loads it anew and unloads the one that ran */
    const hashOf = () =>
      tools.versionsOf('one').find(each => each.tool === 'knowledge-timeline' && each.version === '0.6.0')?.hash;
    const before = hashOf();
    assert.match(before ?? '', /^[0-9a-f]{16}$/);
    await tools.reload();
    assert.equal(hashOf(), before);
    assert.deepEqual(counted.toolUnloadTest, { loaded: 1, disposed: 1 });
    await writeFile(join(made, said.service), (await readFile(join(made, said.service), 'utf8')) + '// changed\n');
    await tools.reload();
    assert.notEqual(hashOf(), before);
    assert.deepEqual(counted.toolUnloadTest, { loaded: 2, disposed: 2 });
    assert.equal(tools.registered().length, 1);
    counted.toolUnloadTest.disposed = 1;

    /* and a change of what a project runs unloads what it ran before */
    await choose(one, '0.0.1');
    await tools.follow('one', one);
    assert.deepEqual(tools.registered(), []);
    assert.equal(counted.toolUnloadTest.disposed, 2);
  } finally {
    delete counted.toolUnloadTest;
    await rm(home, { recursive: true, force: true });
  }
});
