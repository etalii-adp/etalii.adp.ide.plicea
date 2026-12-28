/* A tool that keeps its documents in a format of its own checks them on the service whenever a file is another
   (ADP-CROSSCUT-006; Peter, 2026-12-13): each kind of the catalogue has a check, or says here why it needs none. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../src/core/platform/present';
import { userTools } from '../../src/core/loader/set';

/* what is checked in another way, by the kind it is of; a line goes away with its reason */
const CHECKED_ELSEWHERE: Readonly<Record<string, string>> = {
  'data-entity': 'an entity type is held in the file of its ontology model, whose tool checks it',
  'web-page':
    'a web page is three files, which the service reads together (src/core/service/workspace/project/page.ts)',
  'knowledge-scribbles':
    'its tool reads a drawing strictly: whatever is wrong in one is an error of the file (disk/disk.ts)',
};
/* a kind of text the tool shows as it is: its format is a language's, whose own tool finds what is wrong in it */
const isText = (kind: { tool?: string; text?: boolean }): boolean => kind.tool === 'code' || !!kind.text;

test('every kind that keeps a document in a format of its own has a check, or a reason to have none', () => {
  const { kinds, checks = {}, folderChecks = {} } = userTools();
  const unchecked = kinds
    .filter(kind => kind.stored !== undefined && !isText(kind) && !checks[kind.name] && !folderChecks[kind.name])
    .map(kind => kind.name);
  assert.deepEqual(unchecked.sort(), Object.keys(CHECKED_ELSEWHERE).sort());
});

const check = async (kind: string, document: unknown): Promise<readonly string[]> =>
  (await present(userTools().checks?.[kind], kind)({ text: '', document })).map(found =>
    typeof found === 'string' ? found : found.message,
  );

test('a form, a checklist and a diagram of steps are checked, with where and in words', async () => {
  const right = {
    sections: [
      [
        'Data',
        [
          ['Format', 'sel', 'CSV'],
          ['Retries', 'num', 3],
          ['On', 'tog', true],
        ],
      ],
    ],
  };
  assert.deepEqual(await check('data-source', right), []);
  assert.deepEqual(
    await check('data-source', {
      sections: [
        [
          'Data',
          [
            ['Format', 'slider', 'CSV'],
            ['Schema', 'ref', 'Meter'],
            ['On', 'tog', 'yes'],
          ],
        ],
        ['Left'],
      ],
    }),
    [
      'sections[0][1][0][1] is not "sel" or "text" or "mono" or "num" or "area" or "secret" or "ref" or "tog" or "chips"',
      'sections[0][1][1] is not a reference: a label, "ref", a name and an id',
      'sections[0][1][2][2] is not true or false',
      'sections[1] is not a section: a title and its settings',
    ],
  );
  assert.deepEqual(
    await check('quality-test-suite', { rows: [['A', 'Passed', 'QA'], ['B', 'Maybe', 'QA'], ['C']], lastRun: '' }),
    [
      'rows[1][1] is not "Passed" or "Failed" or "Not run"',
      'rows[2] is not a row: what is checked, its result and who does it',
    ],
  );
  assert.deepEqual(
    await check('deployment-release', {
      nodes: [
        { n: 'Build', t: 'Stage', x: 0, y: 0 },
        { n: 'X', t: 'Sink', x: 1, y: 0 },
      ],
      edges: [[0, 2]],
    }),
    ['nodes[1].t is not "Stage" or "Gate" or "Deploy" or "Test"', 'edges[0][1] is no step: there are 2'],
  );
  assert.deepEqual(await check('ai-agent', undefined), ['it does not read as a document of its tool']);
});

test('an ontology model and a knowledge graph name only what is there', async () => {
  assert.deepEqual(
    await check('data-ontology', {
      entities: { a: { name: 'User', attrs: ['email: text'] }, b: { attrs: [] } },
      relations: [['a', 'c', 'has']],
    }),
    ['entities.b.name is missing', 'relations[0][1] names the entity type "c", which is not there'],
  );
  assert.deepEqual(
    await check('data-knowledge-graph', {
      types: [{ name: 'Region', colour: 'blue', properties: [] }],
      relations: [{ name: 'contains', from: 'Region', to: 'Site' }],
      nodes: [
        { id: 'n', type: 'Region', name: 'North', values: { size: [1] } },
        { id: 'm', type: 'Place', name: 'M' },
      ],
      edges: [
        ['n', 'contains', 'x'],
        ['n', 'feeds', 'm'],
      ],
    }),
    [
      'nodes[0].values.size is not a text',
      'relations[0].to names the type "Site", which is not there',
      'nodes[1].type names the type "Place", which is not there',
      'edges[0][2] names the node "x", which is not there',
      'edges[1][1] names the relation "feeds", which is not there',
    ],
  );
});
