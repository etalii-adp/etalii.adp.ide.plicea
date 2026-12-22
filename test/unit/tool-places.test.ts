/* Where a tool can run (src/core/platform/kind.ts, ToolPlace; Peter, 2026-12-22): every tool says it in its tool.ts, and
   where Plicea runs at a place a tool does not run on, as the online version, the tool is off there: its kind stays a
   kind, so the hierarchy reads as it did, and what it does is not in the sets (src/core/loader/loaded.ts, givenHere). */
import './tools-given';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { givenHere, notRunningOn, packageRefused, placesOf } from '../../src/core/loader/loaded';
import { EVERY_PLACE } from '../../src/core/platform/kind';
import { GIVEN, USER_STATEMENTS } from '../../src/core/service/workspace/tools-given';

const NAMED = USER_STATEMENTS.named ?? {};

test('every tool says where it can run, and one runs where each tool it cannot run without does', () => {
  assert.ok(Object.keys(NAMED).length > 100);
  for (const [tool, said] of Object.entries(NAMED)) {
    assert.ok(said.runsOn?.length, `${tool} says nowhere it runs (runsOn of its tool.ts)`);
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

test('in the online version the tools that run on a computer alone are off, and in the program none is', () => {
  assert.deepEqual(GIVEN.notHere, []);
  const web = givenHere(GIVEN, USER_STATEMENTS, 'web');
  assert.deepEqual([...(web.notHere ?? [])].sort(), ['ai-anthropic-project', 'data-gis-osm-overpass']);
  assert.deepEqual(web.places?.['data-gis-osm-overpass'], ['local']);
  assert.deepEqual(web.places?.['knowledge-mind-map'], ['web', 'local']);
  const VIEWER = 'adp/ai-anthropic-project';
  assert.ok(GIVEN.user.calls?.[VIEWER]);
  assert.equal(web.user.calls?.[VIEWER], undefined);
  assert.ok(GIVEN.user.functions?.some(one => one.tool === 'data-gis-osm-overpass'));
  assert.ok(!web.user.functions?.some(one => one.tool === 'data-gis-osm-overpass'));
  /* the hierarchy reads as it did, and every other tool is whole */
  assert.deepEqual(web.user.kinds, GIVEN.user.kinds);
  assert.equal(web.user.agents?.['adp/knowledge-mind-map'], GIVEN.user.agents?.['adp/knowledge-mind-map']);
});

test('the tools that are examples say so, and no other does', () => {
  assert.deepEqual(
    Object.entries(NAMED)
      .filter(([, said]) => said.kind?.example)
      .map(([tool]) => tool)
      .sort(),
    [
      'ai-agent',
      'ai-evaluation-set',
      'ai-model',
      'ai-prompt',
      'analysis-query',
      'analysis-view',
      'component-web',
      'data-entity',
      'data-ontology',
      'data-pipeline',
      'data-schema',
      'data-source',
      'data-vocabulary',
      'deployment-environment',
      'deployment-release',
      'quality-procedure',
      'quality-test-suite',
      'web-theme',
    ],
  );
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
