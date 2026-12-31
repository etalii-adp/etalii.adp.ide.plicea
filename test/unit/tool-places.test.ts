/* Where a tool can run (src/core/platform/kind.ts, ToolPlace; Peter, 2026-12-22): every tool says it in its tool.ts, and
   where Plicea runs at a place a tool does not run on, as the online version, the tool is off there: its kind stays a
   kind, so the hierarchy reads as it did, and what it does is not in the sets (src/core/loader/loaded.ts, givenHere). */
import './tools-given';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { givenHere, notLookedAt, notRunningOn } from '../../src/core/loader/loaded';
import { packageRefused } from '../../src/core/loader/package-said';
import { placesOf } from '../../src/core/loader/tool-sets';
import { EVERY_PLACE } from '../../src/core/platform/kind';
import { GIVEN, USER_STATEMENTS } from '../../src/core/service/workspace/tools/tools-given';

const NAMED = USER_STATEMENTS.named ?? {};

test('every tool says where it can run, and one runs where each tool it cannot run without does', () => {
  assert.ok(Object.keys(NAMED).length > 100);
  for (const [tool, said] of Object.entries(NAMED)) {
    assert.ok(said.runsOn.length, `${tool} says nowhere it runs (runsOn of its tool.ts)`);
    assert.ok(
      said.runsOn.every(place => EVERY_PLACE.includes(place)),
      `${tool} runs on ${said.runsOn.join(', ')}`,
    );
    assert.equal(new Set(said.runsOn).size, said.runsOn.length, `${tool} says a place twice`);
    if (said.system || said.kind?.system) {
      assert.deepEqual([...said.runsOn].sort(), [...EVERY_PLACE].sort(), `${tool} is a system tool, never off`);
    }
    for (const need of said.needs ?? []) {
      const lacks = said.runsOn.filter(place => !need.optional && !NAMED[need.tool]?.runsOn.includes(place));
      assert.deepEqual(lacks, [], `${tool} runs on ${lacks.join(', ')}, where ${need.tool}, which it needs, does not`);
    }
  }
});

test('a tool that cannot run without one that does not run at a place does not run there either', () => {
  const not = notRunningOn('web', {
    reads: { runsOn: ['local'] },
    shows: { runsOn: ['web', 'local'], needs: [{ tool: 'reads', range: '*' }] },
    lists: { runsOn: ['web', 'local'], needs: [{ tool: 'shows', range: '*' }] },
    works: { runsOn: ['web', 'local'], needs: [{ tool: 'reads', range: '*', optional: true }] },
    older: {},
  });
  assert.deepEqual([...not].sort(), ['lists', 'reads', 'shows']);
});

test('a guest of a collaboration has the tools that show what its host answers, and none that answers only its own user', () => {
  const off = notLookedAt('web', USER_STATEMENTS.named ?? {}, GIVEN.user);
  for (const tool of ['code-dotnet-analysis-sonar', 'code-git-history']) {
    assert.ok(GIVEN.user.added?.[`adp/${tool}`], tool);
    assert.equal(off.has(tool), false, tool);
  }
  for (const [type, calls] of Object.entries(GIVEN.user.calls ?? {})) {
    if (GIVEN.user.added?.[type] && !Object.values(calls).some(call => call.looked)) {
      assert.ok(off.has(type.replace('adp/', '')), type);
    }
  }
  assert.ok(off.has('ai-anthropic-project'), 'one the online version lacks is still off');
  const guest = givenHere(GIVEN, USER_STATEMENTS, 'web', true);
  assert.ok(guest.user.added?.['adp/code-dotnet-analysis-sonar']);
  assert.equal(givenHere(GIVEN, USER_STATEMENTS, 'web').user.added?.['adp/code-dotnet-analysis-sonar'], undefined);
});

test('in the online version the tools that run on a computer alone are off, and in the program none is', () => {
  assert.deepEqual(GIVEN.notHere, []);
  const web = givenHere(GIVEN, USER_STATEMENTS, 'web');
  assert.deepEqual([...(web.notHere ?? [])].sort(), [
    'ai-anthropic-project',
    'code-dotnet-analysis-sonar',
    'data-gis-osm-overpass',
    'language-csharp',
    'language-python',
    'language-rust',
    'language-typescript',
  ]);
  assert.deepEqual(web.places?.['data-gis-osm-overpass'], ['local']);
  assert.deepEqual(web.places['knowledge-mind-map'], ['web', 'local']);
  const VIEWER = 'adp/ai-anthropic-project';
  assert.ok(GIVEN.user.calls?.[VIEWER]);
  assert.equal(web.user.calls?.[VIEWER], undefined);
  assert.ok(GIVEN.user.functions?.some(one => one.tool === 'data-gis-osm-overpass'));
  assert.ok(!web.user.functions?.some(one => one.tool === 'data-gis-osm-overpass'));
  /* the hierarchy reads as it did, and every other tool is whole */
  assert.deepEqual(web.user.kinds, GIVEN.user.kinds);
  assert.equal(web.user.agents?.['adp/knowledge-mind-map'], GIVEN.user.agents?.['adp/knowledge-mind-map']);
});

test('the example tools are tagged showcase, the C# language preview, and no other tool has a tag', () => {
  assert.deepEqual(
    Object.entries(NAMED)
      .flatMap(([tool, said]) => (said.tag ? [`${tool}: ${said.tag}`] : []))
      .sort(),
    [
      'ai-agent: showcase',
      'ai-evaluation-set: showcase',
      'ai-model: showcase',
      'ai-prompt: showcase',
      'application-mobile: showcase',
      'application-project: showcase',
      'application-service: showcase',
      'application-web: showcase',
      'component-web: showcase',
      'data-entity: showcase',
      'data-ontology: showcase',
      'data-pipeline: showcase',
      'data-schema: showcase',
      'data-source: showcase',
      'data-vocabulary: showcase',
      'deployment-environment: showcase',
      'deployment-release: showcase',
      /* its language service is one its publisher still calls a preview (etalii.adp spec 126, FR-031) */
      'language-csharp: preview',
      'platform-channel: showcase',
      'platform-data-store: showcase',
      'platform-service: showcase',
      'quality-procedure: showcase',
      'quality-test-suite: showcase',
      'source-file: showcase',
      'web-theme: showcase',
    ],
  );
  assert.equal(givenHere(GIVEN, USER_STATEMENTS, 'web').tags?.['ai-prompt'], 'showcase');
});

test('a package says where its tool runs by the names of places alone, and one that says nothing runs on each', () => {
  const said = { tool: 'one', version: '0.0.1', plicea: 'dev' };
  assert.equal(packageRefused({ ...said, runsOn: ['web', 'local'] }), '');
  assert.equal(packageRefused(said), '');
  for (const runsOn of [[], ['desktop'], 'web', [1]]) {
    assert.match(packageRefused({ ...said, runsOn }), /"runsOn"/);
  }
  assert.deepEqual(placesOf({ package: {}, shared: {} }), EVERY_PLACE);
  assert.deepEqual(placesOf({ package: { runsOn: ['local'] }, shared: { runsOn: ['web'] } }), ['local']);
});
