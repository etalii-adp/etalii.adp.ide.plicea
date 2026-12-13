/* What the check of each tool with a file format of its own finds wrong in a file it still reads (the checks of
   src/tools/_service/statement.ts, DocumentChecks), in words with where; and nothing in one that is right. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DocumentChecks } from '../../src/tools/_service/statement';
import { CHECKS } from '../../src/tools/adp-users/_service/tools-checks.generated';
import { checks as specKit } from '../../src/tools/github/github-spec-kit/service/checks/checks';

const check = async (kind: string, document: unknown, text = ''): Promise<readonly string[]> => {
  const one: DocumentChecks | undefined = kind === 'speckit' ? specKit : CHECKS[kind];
  assert.ok(one, `${kind} has no check`);
  return one({ text, document });
};

test('every tool with a file format of its own has a check', () => {
  for (const kind of [
    'timeline',
    'depgraph',
    'causalloop',
    'mindmap',
    'geodata',
    'geomap',
    'knowledgetable',
    'wardley',
    'hypegraph',
    'graphquery',
    'graphview',
    'schema',
    'knowledgebase',
    'hypecycle',
    'requirements',
    'promptqueue',
  ])
    assert.ok(CHECKS[kind], kind);
});

test('each check says what is wrong, with where, and nothing of a file that is right', async () => {
  assert.deepEqual(
    await check('mindmap', { root: { text: 'A', colour: 'blue', children: [{ text: 'B', colour: '#12ab9f' }] } }),
    [],
  );
  assert.deepEqual(
    await check('mindmap', { root: { id: 'a', text: 'A', colour: 'pink', children: [{ id: 'a', text: 'B' }] } }),
    [
      'root.colour is not "blue" or "green" or "orange" or "purple" or "teal" or "red" or "yellow"',
      'the id "a" is carried by 2 nodes; an id is carried by one',
    ],
  );
  assert.deepEqual(
    await check('wardley', {
      components: [
        { name: 'User', visibility: 1, evolution: 0.5 },
        { name: 'X', visibility: 1.5, evolution: 0 },
      ],
      needs: [[0, 4]],
    }),
    ['components[1].visibility is not a number from 0 to 1', 'needs[0][1] is no component: there are 2'],
  );
  assert.deepEqual(
    await check('hypegraph', {
      trends: [{ name: 'T', start: '2026-05', stop: '2025-01', row: 0, phases: 5 }],
      triggers: [],
      influences: [{ to: 0 }],
    }),
    [
      'trends[0].phases is not a whole number from 1 to 4',
      'influences[0] comes from neither or both a trend and a trigger: it comes from one',
      'trends[0] stops before it starts',
    ],
  );
  assert.deepEqual(await check('graphquery', { text: 'MATCH (c:Customer) RETURN c.name' }), []);
  assert.match(
    (await check('graphquery', { text: 'MATCH (c:Customer RETURN' }))[0]!,
    /^text is no query: Line 1, column/,
  );
  assert.match(
    (await check('geomap', { layers: [{ name: 'L', colour: 'red', filter: 'within(' }] }))[0]!,
    /^layers\[0\]\.filter is no filter: /,
  );
  assert.deepEqual(await check('geomap', { layers: [{ name: 'L', colour: 'pink' }], zoom: 40 }), [
    'layers[0].colour is not "blue" or "green" or "orange" or "purple" or "teal" or "yellow" or "red" or "muted"',
    'zoom is not from 3 to 18, as close as the map shows',
  ]);
  assert.deepEqual(
    await check('knowledgebase', { properties: [{ name: 'Title', type: 'title' }], entries: [{ cells: ['a', 'b'] }] }),
    ['entries[0] has 2 cells, and there are 1 properties'],
  );
  assert.deepEqual(await check('hypecycle', { trends: [{ name: 'T', at: 120, plateau: 'soon' }] }), [
    'trends[0].at is not a number from 0 to 100',
    'trends[0].plateau is not "under 2 years" or "2 to 5 years" or "5 to 10 years" or "over 10 years" or "obsolete before"',
  ]);
  assert.deepEqual(
    await check('requirements', {
      requirements: [{ id: 'R', title: 'A', children: [{ id: 'R', title: 'B', state: 'Done' }] }],
    }),
    [
      'requirements[0].children[0].state is not "Draft" or "Approved" or "Implemented" or "Verified"',
      'the id "R" is carried by 2 requirements; an id is carried by one',
    ],
  );
  assert.deepEqual(
    await check('geodata', {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          id: 'a',
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 2],
              ],
            ],
          },
          properties: {},
        },
      ],
    }),
    ['features[0].geometry.coordinates[0] is not closed: its last place is not its first'],
  );
  assert.deepEqual(
    await check('knowledgetable', {
      activeView: 'gone',
      properties: [{ id: 'p', name: 'Name', type: 'text', title: true }],
      views: [{ id: 'v', name: 'All', sorts: [{ property: 'q' }] }],
      rows: [{ id: 'r', cells: [{ property: 'x', text: 'a' }] }],
    }),
    [
      'rows[0].cells[0] names the property "x", which the table does not have',
      'views[0].sorts[0] names the property "q", which the table does not have',
      'activeView names the view "gone", which the table does not have',
    ],
  );
  assert.deepEqual(await check('promptqueue', undefined, '# Next\n'), [
    'line 1 does not say what the file is: <!-- ded: 0.2 designer: etalii/prompt-queue -->',
    'it has no list of prompts: a line ## Prompts, with the prompts under it',
  ]);
  assert.deepEqual(await check('speckit', undefined, 'root: ../elsewhere\n'), [
    'root leads out of the folder of the file (../elsewhere): the designer shows the folder of the file instead',
  ]);
  assert.deepEqual(await check('speckit', undefined, 'root: [\n'), [
    (await check('speckit', undefined, 'root: [\n'))[0]!,
  ]);
  assert.match((await check('speckit', undefined, 'root: [\n'))[0]!, /^it is not YAML: /);
  assert.deepEqual(await check('wardley', undefined), ['it is not JSON']);
});

test('an .adp is checked against the settings schema of its kind: what it does not allow is told, an id of any shape is not', async () => {
  const { settingsFindings } = await import('../../src/core/service/workspace/settings-checks');
  const kind = 'adp/knowledge-timeline@0.0.1';
  assert.deepEqual(settingsFindings(kind, { id: 'short', name: 'Plan', kind, file: 'plan.tml' }), []);
  const found = settingsFindings(kind, { id: 'short', name: 'Plan', kind, file: 'plan.txt', colourful: true });
  assert.ok(
    found.some(one => one.includes('colourful')),
    found.join('\n'),
  );
  assert.ok(
    found.some(one => one.startsWith('file ')),
    found.join('\n'),
  );
  assert.deepEqual(settingsFindings('adp/no-such-tool@0.0.1', { anything: 1 }), []);
});
