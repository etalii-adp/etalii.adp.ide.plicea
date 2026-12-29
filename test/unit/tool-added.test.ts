/* A tool Plicea does not come with, added by its package (etalii.adp spec 116, part I, FR-034, FR-038,
   src/core/service/workspace/tools/tool-loading.ts start): the program finds it in a folder the host instance names, adds it
   to every project at its newest release, and its kind is in the catalogue, the sets and the versions the pages load;
   without the folder it is not there. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { packageTool } from '../../scripts/tool-package.mjs';
import { provideTools, userTools } from '../../src/core/loader/set';
import { GIVEN, USER_STATEMENTS } from '../../src/core/service/workspace/tools/tools-given';
import { ProjectTools } from '../../src/core/service/workspace/tools/tool-loading';
import { catalogue } from '../../src/core/service/catalogue';
import { recipes as wizardRecipes, tools as wizardTools } from '../../src/core/service/catalogue/wizard';
import { proposalsOf } from '../../src/core/client/wizard/wizard-guide';

const TOOL = join('test', 'support', 'tools', 'test-note');
/* what the wizard proposes for a description, of the tools it is handed now */
const proposed = (description: string): Array<string | undefined> =>
  proposalsOf(
    description,
    wizardTools().map(tool => ({
      id: tool.id ?? '',
      label: tool.label ?? '',
      about: tool.about ?? '',
      keywords: tool.keywords ?? [],
      here: tool.here !== false,
    })),
    [],
  ).map(one => one.tool);

test('a tool Plicea does not come with is added by its package, and is gone without it', async () => {
  const home = await mkdtemp(join(tmpdir(), 'tool-added-'));
  try {
    const folders = { data: join(home, 'data'), settings: join(home, 'settings') };
    await mkdir(folders.settings, { recursive: true });
    await mkdir(folders.data, { recursive: true });
    const places = join(home, 'packages');
    await packageTool(TOOL, '0.1.0', join(places, 'older'));
    await packageTool(TOOL, '0.2.0', join(places, 'newer'));
    await packageTool(TOOL, '0.3.0-preview.1', join(places, 'preview'));
    const project = join(home, 'project');
    await mkdir(project);

    /* without a place that has it, it is not there */
    const without = new ProjectTools({ folders, tools: GIVEN, statements: USER_STATEMENTS });
    await without.start();
    assert.ok(!userTools().kinds.some(kind => kind.name === 'test-note'));
    /* nor in the New Project wizard, which proposes nothing for its words (etalii.adp spec 127, FR-021) */
    assert.ok(!wizardTools().some(tool => tool.id === 'test-note'));
    assert.deepEqual(proposed('tuning a zither'), []);

    await writeFile(join(folders.settings, 'host-settings.yaml'), `toolLocations.folders: ${JSON.stringify(places)}\n`);
    const tools = new ProjectTools({ folders, tools: GIVEN, statements: USER_STATEMENTS });
    await tools.start();
    /* every project has it at its newest release, the catalogue lists it, and its forms read its files */
    assert.ok(userTools().kinds.some(kind => kind.name === 'test-note'));
    assert.ok(catalogue().kinds.some(kind => kind.name === 'test-note'));
    assert.ok(userTools().forms['adp/test-note']);
    /* and the wizard offers it, with nothing of the wizard changed for it: in the field its purpose is of, by its own
       sentence, proposed for its own words, and kept it brings one item of its kind (FR-019 to FR-021, SC-006) */
    const offered = wizardTools().find(tool => tool.id === 'test-note');
    assert.deepEqual(
      [offered?.label, offered?.field, offered?.about, offered?.here, offered?.usual],
      ['Test note', 'science', 'Keep a note on how an instrument is tuned.', true, false],
    );
    assert.deepEqual(proposed('tuning a zither'), ['test-note']);
    const recipe = wizardRecipes().find(one => one.id === offered?.recipe);
    assert.deepEqual(
      [recipe?.needs, recipe?.elements?.map(element => element.kind)],
      [[offered?.option], ['test-note']],
    );
    await tools.follow('project', project);
    const row = tools.versionsOf('project').find(one => one.tool === 'test-note');
    assert.deepEqual([row?.version, row?.loaded], ['0.2.0', true]);
    assert.ok(tools.within('project', () => userTools().kinds.some(kind => kind.name === 'test-note')));
    /* the pages load its code from the program */
    assert.ok(tools.fileOf(`plicea-tools/${encodeURIComponent('test-note@0.2.0')}/tool.json`)?.length);
    assert.deepEqual(
      tools.problemsOf('project').filter(one => one.error),
      [],
    );
  } finally {
    provideTools(GIVEN);
    /* taken away, the wizard offers and proposes it no longer */
    assert.ok(!wizardTools().some(tool => tool.id === 'test-note'));
    assert.deepEqual(proposed('tuning a zither'), []);
    await rm(home, { recursive: true, force: true });
  }
});
