/* What every import of many things at once (src/tools/_service/agent-kit.ts, importEach) does, and how the program holds
   a list of objects or of lists to its parameter (src/core/service/workspace/agent/tools.ts, wrongArgs): an entry that
   is wrong is refused alone, by its place in the list, and a call that took nothing is refused as a whole. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importEach, refusedSaid } from '../../src/tools/_service/agent-kit';
import { wrongArgs } from '../../src/core/service/workspace/agent/tools';
import type { AgentParameters } from '../../src/tools/_service/agent';

test('an import takes the entries that are right and refuses the others by their place', () => {
  const taken: number[] = [];
  const done = importEach({ list: [{ n: 1 }, 'text', { n: 3 }, { n: -1 }] }, 'list', (entry, place) => {
    if ((entry.n as number) < 0) throw new Error('n is below 0');
    taken.push(place);
  });
  assert.deepEqual(taken, [1, 3]);
  assert.deepEqual(done, { taken: 2, refused: ['2: it is not of the form the list asks for', '4: n is below 0'] });
  assert.match(
    refusedSaid(done.refused),
    /^Refused 2 \(by their place in the list, counted from 1\): 2: .*; 4: n is below 0\./,
  );
  assert.equal(refusedSaid([]), '');
  assert.throws(() => importEach({ list: [] }, 'list', () => {}), /a list of one thing to import at least/);
  assert.throws(() => importEach({ list: [{}, {}] }, 'list', () => {}, 1), /holds 2: one call imports 1 at most/);
  assert.throws(
    () =>
      importEach({ list: [{}] }, 'list', () => {
        throw new Error('no');
      }),
    /Nothing was imported: every one of the 1 was refused\. Refused 1 .*1: no/,
  );
});

test('a list of objects or of lists is held to being one, and what each entry holds is left to the function', () => {
  const parameters: AgentParameters = {
    type: 'object',
    properties: {
      things: {
        type: 'array',
        description: 'Things.',
        items: { type: 'object', properties: { name: { type: 'string', description: 'A name.' } }, required: ['name'] },
      },
      rows: { type: 'array', description: 'Rows.', items: { type: 'array', items: { type: 'string' } } },
    },
  };
  assert.equal(wrongArgs(parameters, { things: [{ name: 'a' }, { other: 1 }], rows: [['a', 2]] }), undefined);
  assert.match(wrongArgs(parameters, { things: ['a'] })!, /"things" must be a list of objects/);
  assert.match(wrongArgs(parameters, { rows: [{}] })!, /"rows" must be a list of lists of texts/);
});
