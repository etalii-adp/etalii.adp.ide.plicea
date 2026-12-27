/* What every import of many things at once (src/core/platform/service/agent-kit.ts, importEach) does, and how the program holds
   a list of objects or of lists to its parameter (src/core/service/workspace/agent/tools.ts, wrongArgs): an entry that
   is wrong is refused alone, by its place in the list, and a call that took nothing is refused as a whole. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importEach, refusedSaid } from '../../src/core/platform/service/agent-kit';
import { wrongArgs } from '../../src/core/service/workspace/agent/tools';
import type { AgentParameters } from '../../src/core/platform/service/agent';

test('an import takes the entries that are right and refuses the others by their place', () => {
  const taken: number[] = [];
  const done = importEach({ list: [{ n: 1 }, 'text', { n: 3 }, { n: -1 }] }, 'list', (entry, place) => {
    if ((entry.n as number) < 0) {
      throw new Error('n is below 0');
    }
    taken.push(place);
  });
  assert.deepEqual(taken, [1, 3]);
  assert.deepEqual(done, { taken: 2, refused: ['2: it is not of the form the list asks for', '4: n is below 0'] });
  assert.match(
    refusedSaid(done.refused),
    /^Refused 2 \(by their place in the list, counted from 1\): 2: .*; 4: n is below 0\./,
  );
  assert.equal(refusedSaid([]), '');
  assert.throws(() => importEach({ list: [] }, 'list', () => undefined), /a list of one thing to import at least/);
  assert.throws(
    () => importEach({ list: [{}, {}] }, 'list', () => undefined, 1),
    /holds 2: one call imports 1 at most/,
  );
  assert.throws(
    () =>
      importEach({ list: [{}] }, 'list', () => {
        throw new Error('no');
      }),
    /Nothing was imported: every one of the 1 was refused\. Refused 1 .*1: no/,
  );
});

test('every entry of a list and every member of an object is held to its schema, at every depth', () => {
  const parameters: AgentParameters = {
    type: 'object',
    properties: {
      things: {
        type: 'array',
        description: 'Things.',
        maxItems: 3,
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'A name.' },
            size: { type: 'integer', description: 'A size.', minimum: 1, maximum: 9 },
            tags: { type: 'array', description: 'Tags.', items: { type: 'string', enum: ['a', 'b'] } },
          },
          required: ['name'],
        },
      },
      rows: { type: 'array', description: 'Rows.', items: { type: 'array', items: { type: 'string' } } },
      share: { type: 'number', description: 'A share.', minimum: 0, maximum: 1 },
      word: { type: 'string', description: 'A word.', maxLength: 3 },
    },
  };
  assert.equal(
    wrongArgs(parameters, {
      things: [{ name: 'a', size: 2, tags: ['a'] }, { name: 'b' }],
      rows: [['a', 'b']],
      share: 1,
    }),
    undefined,
  );
  assert.match(
    present(wrongArgs(parameters, { things: ['a'] }), "wrongArgs(parameters, { things: ['a'] })"),
    /"things\[0\]" must be an object, not "a"/,
  );
  assert.match(
    present(wrongArgs(parameters, { rows: [{}] }), 'wrongArgs(parameters, { rows: [{}] })'),
    /"rows\[0\]" must be a list/,
  );
  assert.match(
    present(wrongArgs(parameters, { rows: [['a', 2]] }), 'what wrongArgs answers'),
    /"rows\[0\]\[1\]" must be a string, not 2/,
  );
  assert.match(
    present(wrongArgs(parameters, { things: [{ other: 1 }] }), 'what wrongArgs answers'),
    /"things\[0\].name" is missing: A name\./,
  );
  assert.match(
    present(wrongArgs(parameters, { things: [{ name: 'a', other: 1 }] }), 'what wrongArgs answers'),
    /"things\[0\]" takes no "other"/,
  );
  assert.match(
    present(wrongArgs(parameters, { things: [{ name: 'a', size: 0 }] }), 'what wrongArgs answers'),
    /"things\[0\].size" must be 1 or more, not 0/,
  );
  assert.match(
    present(wrongArgs(parameters, { things: [{ name: 'a', size: 2.5 }] }), 'what wrongArgs answers'),
    /must be a whole number, not 2\.5/,
  );
  assert.match(
    present(wrongArgs(parameters, { things: [{ name: 'a', tags: ['c'] }] }), 'what wrongArgs answers'),
    /"things\[0\].tags\[0\]" must be one of "a", "b"/,
  );
  assert.match(
    present(
      wrongArgs(parameters, { things: [{ name: 'a' }, { name: 'b' }, { name: 'c' }, { name: 'd' }] }),
      'what wrongArgs answers',
    ),
    /must hold 3 at most, not 4/,
  );
  assert.match(
    present(wrongArgs(parameters, { share: 1.5 }), 'wrongArgs(parameters, { share: 1.5 })'),
    /"share" must be 1 or less, not 1\.5/,
  );
  assert.match(
    present(wrongArgs(parameters, { word: 'four' }), "wrongArgs(parameters, { word: 'four' })"),
    /"word" must be 3 characters long at most, not 4/,
  );
});
