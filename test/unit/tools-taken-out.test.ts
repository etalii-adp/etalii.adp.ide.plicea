/* An installed Plicea takes the tools that can be taken out of it from a folder of its own, a package's folder each
   (src/desktop/after-pack.mjs, src/service/adp-workspace.ts --tools; Peter, 2026-12-21): a tool whose folder was
   removed does not run, nor does a tool that cannot run without it, and the folder is listed among the folders tools
   are found in (Settings > Tools). */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { takenFrom, type PackageIndex } from '../../src/core/loader/packaged';
import type { ToolNeed } from '../../src/core/platform/kind';
import { levelIn, listFolderIn } from '../../src/core/service/workspace/stores/layers';
import { TOOL_FOLDERS } from '../../src/core/storage/rules';
import { packageTool } from '../../scripts/tool-package.mjs';
import { provideTools } from '../../src/core/loader/set';
import { GIVEN, USER_STATEMENTS } from '../../src/core/service/workspace/tools/tools-given';
import { ProjectTools } from '../../src/core/service/workspace/tools/tool-loading';

const said = (tool: string, needs: readonly ToolNeed[] = []) => ({
  tool,
  version: '0.0.1',
  plicea: 'dev',
  needs,
});
const INDEX: Pick<PackageIndex, 'tools' | 'said'> = {
  tools: [
    { tool: 'structure-group', package: 'structure-group@0.0.1/', set: 'adp-users' },
    { tool: 'library-geo', package: 'library-geo@0.0.1/', set: 'libraries', removable: true },
    { tool: 'data-gis-geojson', package: 'data-gis-geojson@0.0.1/', set: 'adp-users', removable: true },
    { tool: 'analysis-map', package: 'analysis-map@0.0.1/', set: 'adp-users', removable: true },
    { tool: 'knowledge-timeline', package: 'knowledge-timeline@0.0.1/', set: 'adp-users', removable: true },
  ],
  said: {
    'structure-group@0.0.1/': said('structure-group'),
    'library-geo@0.0.1/': said('library-geo'),
    'data-gis-geojson@0.0.1/': said('data-gis-geojson', [{ tool: 'library-geo', range: '>=0.0.1 <1.0.0' }]),
    'analysis-map@0.0.1/': said('analysis-map', [{ tool: 'data-gis-geojson', range: '>=0.0.1 <1.0.0' }]),
    'knowledge-timeline@0.0.1/': said('knowledge-timeline', [
      { tool: 'library-geo', range: '>=0.0.1 <1.0.0', optional: true },
    ]),
  },
};

test('a tool whose folder was removed does not run, nor do the tools that cannot run without it', () => {
  const { runs, left } = takenFrom(INDEX, folder => folder !== 'library-geo@0.0.1/');
  assert.deepEqual([...runs].sort(), ['knowledge-timeline', 'structure-group']);
  assert.equal(left.length, 3);
  assert.match(present(left[0], 'left[0]'), /^library-geo was taken out/);
  assert.ok(left.some(words => words.startsWith('analysis-map does not run without data-gis-geojson')));
});

test('a tool that cannot be taken out runs without its folder, and every tool runs where every folder is there', () => {
  assert.ok(takenFrom(INDEX, () => false).runs.has('structure-group'));
  const all = takenFrom(INDEX, () => true);
  assert.equal(all.runs.size, INDEX.tools.length);
  assert.deepEqual(all.left, []);
});

test('the folder is listed first among the folders tools are found in, once', async () => {
  const home = await mkdtemp(join(tmpdir(), 'tools-taken-out-'));
  try {
    const file = join(home, 'host-settings.yaml');
    const own = join(home, 'tools');
    await writeFile(file, `${TOOL_FOLDERS}: ${JSON.stringify(join(home, 'mine'))}\nappearance.grid: false\n`);
    await listFolderIn(file, TOOL_FOLDERS, own);
    await listFolderIn(file, TOOL_FOLDERS, own);
    const level = await levelIn(file);
    assert.equal(JSON.parse(present(level[TOOL_FOLDERS], 'level[TOOL_FOLDERS]')), `${own}\n${join(home, 'mine')}`);
    assert.equal(level['appearance.grid'], 'false');
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test('the program lists its own folder, finds no second version there of a tool it runs while it is unchanged, and follows a change and a removal there live', async () => {
  const home = await mkdtemp(join(tmpdir(), 'tools-own-'));
  let tools: ProjectTools | undefined;
  try {
    const folders = { data: join(home, 'data'), settings: join(home, 'settings') };
    await mkdir(folders.settings, { recursive: true });
    await mkdir(folders.data, { recursive: true });
    const own = join(home, 'tools');
    await mkdir(own);
    /* a package of a tool Plicea comes with, as the installed app has it, and one of a tool it does not come with */
    const made = join(home, 'made');
    const mindMap = join('src', 'tools', 'adp-users', 'knowledge-mind-map', '0.0.1');
    await rename(await packageTool(mindMap, '0.0.1', made), join(own, 'knowledge-mind-map@0.0.1'));
    await rename(
      await packageTool(join('test', 'support', 'tools', 'test-note'), '0.2.0', made),
      join(own, 'test-note@0.2.0'),
    );
    /* and of a tool without a kind that is called by a name of its own */
    const overpass = join('src', 'tools', 'adp-users', 'data-gis-osm-overpass', '0.0.1');
    await rename(await packageTool(overpass, '0.0.1', made), join(own, 'data-gis-osm-overpass@0.0.1'));
    /* and of a tool without a kind that is called by no name, as the xUnit tests */
    const xunit = join('src', 'tools', 'external', 'code-dotnet-tests-xunit', '0.0.1');
    await rename(await packageTool(xunit, '0.0.1', made), join(own, 'code-dotnet-tests-xunit@0.0.1'));
    const project = join(home, 'project');
    await mkdir(project);
    tools = new ProjectTools({ folders, tools: GIVEN, statements: USER_STATEMENTS, own });
    await tools.start();
    assert.equal(
      JSON.parse(present((await levelIn(join(folders.settings, 'host-settings.yaml')))[TOOL_FOLDERS], 'the value')),
      own,
    );
    await tools.follow('project', project);
    const versions = tools.versionsOf('project');
    assert.deepEqual(
      versions.filter(one => one.tool === 'knowledge-mind-map').map(one => one.location),
      [''],
      'the version it comes with, and no second one of the folder',
    );
    assert.ok(
      versions.some(one => one.tool === 'test-note' && one.loaded),
      'a tool it does not come with is added',
    );
    assert.deepEqual(
      versions.filter(one => one.tool === 'data-gis-osm-overpass').map(one => [one.version, one.location, one.loaded]),
      [['0.0.1', '', true]],
      'a tool without a kind that is called by a name has its version, as a tool of a kind has',
    );
    assert.deepEqual(
      versions
        .filter(one => one.tool === 'code-dotnet-tests-xunit')
        .map(one => [one.version, one.location, one.loaded, one.label, one.name]),
      [['0.0.1', '', true, '.NET xUnit tests', 'code-dotnet-tests-xunit']],
      'every tool without a kind has its version, its label and the name the levels say it by',
    );

    /* a package that changed there, as Reload builds it again from a clone's src/tools, runs in place of the one Plicea
       came with, without a restart */
    const client = join(own, 'knowledge-mind-map@0.0.1', 'tool.json');
    const told = JSON.parse(await readFile(client, 'utf8')) as Record<string, unknown>;
    await writeFile(client, JSON.stringify({ ...told, plicea: 'changed' }));
    const overpassSaid = join(own, 'data-gis-osm-overpass@0.0.1', 'tool.json');
    await writeFile(
      overpassSaid,
      JSON.stringify({ ...(JSON.parse(await readFile(overpassSaid, 'utf8')) as object), plicea: 'changed' }),
    );
    const xunitSaid = join(own, 'code-dotnet-tests-xunit@0.0.1', 'tool.json');
    await writeFile(
      xunitSaid,
      JSON.stringify({ ...(JSON.parse(await readFile(xunitSaid, 'utf8')) as object), plicea: 'changed' }),
    );
    await tools.reload(true);
    for (const tool of ['knowledge-mind-map', 'data-gis-osm-overpass', 'code-dotnet-tests-xunit']) {
      assert.deepEqual(
        tools
          .versionsOf('project')
          .filter(one => one.tool === tool && one.loaded)
          .map(one => one.location),
        [own],
        tool,
      );
    }
    assert.deepEqual(
      tools.problemsOf('project').filter(one => one.error),
      [],
    );

    /* a tool whose folder was taken out is off for every project, without a restart */
    await rm(join(own, 'knowledge-mind-map@0.0.1'), { recursive: true });
    await tools.reload(true);
    assert.ok(tools.offOf('project').includes('knowledge-mind-map'));
    assert.deepEqual(tools.takenOutOf('project'), ['knowledge-mind-map'], 'and the page is told it was taken out');
    assert.ok(
      tools
        .problemsOf('project')
        .some(one => one.message === `knowledge-mind-map was taken out of ${own}, so it is off for every project.`),
    );
  } finally {
    tools?.close();
    provideTools(GIVEN);
    await rm(home, { recursive: true, force: true });
  }
});

test('a tool Plicea was started without that is put in its own folder while it runs is added at Reload, with its row, at the version every tool is at, and can be switched off', async () => {
  const home = await mkdtemp(join(tmpdir(), 'tools-put-back-'));
  let tools: ProjectTools | undefined;
  try {
    const folders = { data: join(home, 'data'), settings: join(home, 'settings') };
    await mkdir(folders.settings, { recursive: true });
    await mkdir(folders.data, { recursive: true });
    const own = join(home, 'tools');
    await mkdir(own);
    const project = join(home, 'project');
    await mkdir(project);
    /* Plicea built while the xUnit tests were out of the clone's src/tools: it does not come with them */
    const { 'code-dotnet-tests-xunit': gone, ...named } = USER_STATEMENTS.named ?? {};
    assert.ok(gone, 'Plicea comes with the xUnit tests');
    tools = new ProjectTools({ folders, tools: GIVEN, statements: { ...USER_STATEMENTS, named }, own });
    await tools.start();
    await tools.follow('project', project);
    assert.ok(!tools.versionsOf('project').some(one => one.tool === 'code-dotnet-tests-xunit'));

    /* they are put back, and Reload finds their package at 0.0.1, the version every tool Plicea comes with is at */
    const xunit = join('src', 'tools', 'external', 'code-dotnet-tests-xunit', '0.0.1');
    await rename(await packageTool(xunit, '0.0.1', join(home, 'made')), join(own, 'code-dotnet-tests-xunit@0.0.1'));
    await tools.reload(true);
    assert.deepEqual(
      tools
        .versionsOf('project')
        .filter(one => one.tool === 'code-dotnet-tests-xunit')
        .map(one => [one.version, one.location, one.loaded, one.label, one.name]),
      [['0.0.1', own, true, '.NET xUnit tests', 'code-dotnet-tests-xunit']],
      'it runs, with the label and the name of its row on Settings > Tools',
    );
    assert.deepEqual(
      tools.problemsOf('project').filter(one => one.error),
      [],
    );

    /* and it is switched off as every tool is */
    await writeFile(join(project, 'adp-settings.yaml'), 'tools.code-dotnet-tests-xunit: false\n');
    await tools.follow('project', project);
    assert.ok(tools.offOf('project').includes('code-dotnet-tests-xunit'));
  } finally {
    tools?.close();
    provideTools(GIVEN);
    await rm(home, { recursive: true, force: true });
  }
});
