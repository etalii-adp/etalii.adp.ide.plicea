/* A tool a project switched off (Settings > Tools, tools.<kind>) is off in the program for that project
   (src/core/service/workspace/tools/tool-loading.ts, src/core/loader/loaded.ts setWithout): its kind stays a kind, so the
   hierarchy reads as it did, and nothing the tool does beyond that is in the project's set; another project keeps it. */
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { userTools } from '../../src/core/loader/set';
import { GIVEN, USER_STATEMENTS } from '../../src/core/service/workspace/tools/tools-given';
import { ProjectTools } from '../../src/core/service/workspace/tools/tool-loading';

test('a tool a project switched off does nothing for that project, with the tools that cannot run without it, and is back when switched on', async () => {
  const home = await mkdtemp(join(tmpdir(), 'tool-off-'));
  try {
    const folders = { data: join(home, 'data'), settings: join(home, 'settings') };
    await mkdir(folders.settings, { recursive: true });
    await mkdir(folders.data, { recursive: true });
    const off = join(home, 'off');
    const on = join(home, 'on');
    await mkdir(off);
    await mkdir(on);
    await writeFile(join(off, 'adp-settings.yaml'), 'tools.knowledge-causal-loop: false\ntools.mindmap: true\n');
    const told: string[] = [];
    const tools = new ProjectTools({ folders, tools: GIVEN, statements: USER_STATEMENTS }, id => told.push(id));
    await tools.follow('off', off);
    await tools.follow('on', on);
    const TYPE = 'adp/knowledge-causal-loop';
    const whole = userTools();
    assert.ok(whole.agents?.[TYPE], 'the causal loop offers the agent something');
    assert.ok(whole.checks?.['knowledge-causal-loop'] ?? whole.calls?.[TYPE] ?? whole.collaborate.length);

    assert.deepEqual(tools.offOf('on'), []);
    assert.equal(
      tools.within('on', () => userTools()),
      whole,
    );
    /* the visualization of a causal loop cannot run without the causal loop: it is off with it, and that is said */
    assert.deepEqual(tools.offOf('off'), ['knowledge-causal-loop', 'knowledge-causal-loop-visualization']);
    assert.ok(
      tools.problemsOf('off').some(one => one.message.includes('knowledge-causal-loop-visualization is switched off')),
      JSON.stringify(tools.problemsOf('off')),
    );
    const own = tools.within('off', () => userTools());
    /* its kind, its form on disk and how its documents hold items stay, so the project reads as it did */
    assert.deepEqual(
      own.kinds.map(kind => kind.name),
      whole.kinds.map(kind => kind.name),
    );
    assert.equal(own.forms[TYPE], whole.forms[TYPE]);
    assert.equal(own.insides[TYPE], whole.insides[TYPE]);
    assert.equal(own.items?.['knowledge-causal-loop'], whole.items?.['knowledge-causal-loop']);
    assert.equal(own.starters['knowledge-causal-loop'], whole.starters['knowledge-causal-loop']);
    /* and what it does is gone: for the agent, its pages, its checks and a collaboration */
    assert.equal(own.agents?.[TYPE], undefined);
    assert.equal(own.calls?.[TYPE], undefined);
    assert.equal(own.checks?.['knowledge-causal-loop'], undefined);
    assert.ok(own.collaborate.length < whole.collaborate.length);
    assert.ok(!own.offered.some(kind => kind.name === 'knowledge-causal-loop'));
    /* a tool that was not switched off is whole */
    assert.equal(own.agents?.['adp/knowledge-mind-map'], whole.agents['adp/knowledge-mind-map']);

    /* switched on again, the project has the whole set again, and its pages are told */
    told.length = 0;
    await writeFile(join(off, 'adp-settings.yaml'), 'tools.knowledge-causal-loop: true\n');
    await tools.follow('off', off);
    assert.deepEqual(told, ['off']);
    assert.deepEqual(tools.offOf('off'), []);
    /* the documents of the kinds whose tool is another now are read and checked again, once */
    assert.deepEqual([...tools.turnedOf('off')], ['knowledge-causal-loop']);
    assert.deepEqual([...tools.turnedOf('off')], []);
    assert.deepEqual([...tools.turnedOf('on')], []);
    assert.equal(
      tools.within('off', () => userTools()),
      whole,
    );
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});
