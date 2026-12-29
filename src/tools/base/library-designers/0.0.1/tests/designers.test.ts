/* The generic designers the tools share: what is found wrong in the documents of the form, of what is checked row by
   row and of the diagram of steps, and how a text is highlighted. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../../../../../../test/support/no-page';
import type { TextGrammar } from '../../../../../core/platform/client/language';
import { highlight } from '../code/highlight';
import { piecesOf } from '../code/pieces';
import { flowChecks, formChecks, rowChecks } from '../service/checks';

test('a form is held to the kinds of its settings, and each value to what its control can show', async () => {
  const fields = [
    ['Model', 'sel', 'opus'],
    ['Tokens', 'num', 4096],
    ['Streams', 'tog', true],
    ['Tools', 'chips', ['search', 3]],
    ['Prompt', 'ref', 'Triage', 'prompt1'],
  ];
  const form = (...held: unknown[]): unknown => ({ sections: [['General', held]] });
  const found = async (document: unknown): Promise<readonly unknown[]> => formChecks({ text: '', document });
  assert.deepEqual(await found(form(...fields)), []);
  assert.equal((await found(form(['Streams', 'tog', 'yes']))).length, 1);
  assert.equal((await found(form(['Colour', 'rainbow', 'red']))).length, 1);
  assert.deepEqual(await found(form(['Prompt', 'ref', 'Triage'])), [
    'sections[0][1][0] is not a reference: a label, "ref", a name and an id',
  ]);
  assert.deepEqual(await found({ sections: [['General']] }), [
    'sections[0] is not a section: a title and its settings',
  ]);
  assert.deepEqual(await found('text'), ['it does not read as a document of its tool']);
});

test('a row is what is checked, one of three results and who does it', async () => {
  const found = async (...rows: unknown[]): Promise<readonly unknown[]> => rowChecks({ text: '', document: { rows } });
  assert.deepEqual(await found(['Opens', 'Passed', 'Ada'], ['Saves', 'Not run', '']), []);
  assert.equal((await found(['Opens', 'Perhaps', 'Ada'])).length, 1);
  assert.equal((await found(['Opens', 'Passed'])).length, 1);
});

test('a step is of a type its tool has, and an arrow leads to a step there is', async () => {
  const checks = flowChecks('Source', 'Sink');
  const nodes = [
    { n: 'Start', t: 'Source', x: 0, y: 0 },
    { n: 'Mail', t: 'Sink', x: 10, y: 0 },
  ];
  const found = async (document: unknown): Promise<readonly unknown[]> => checks({ text: '', document });
  assert.deepEqual(await found({ nodes, edges: [[0, 1]] }), []);
  const [nowhere, ...more] = await found({ nodes, edges: [[0, 2]] });
  assert.match(String(nowhere), /edges\[0\]/);
  assert.deepEqual(more, []);
  assert.equal((await found({ nodes: [{ n: 'Start', t: 'Gate', x: 0, y: 0 }], edges: [] })).length, 1);
});

test('a text of no language has its keys, numbers, strings and comments marked, and its signs written safely', () => {
  assert.equal(
    highlight('port: 80 # the door\nsays: "a<b"'),
    '<div><span class="ky">port</span>: <span class="nu">80</span> <span class="cm"># the door</span></div>' +
      '<div><span class="ky">says</span>: <span class="s">&quot;a&lt;b&quot;</span></div>',
  );
});

test('the pieces of a text put together are the text, also through states and rules that match nothing', () => {
  const grammar: TextGrammar = {
    start: {
      rules: [
        { match: /"/, as: 'string', to: 'quoted' },
        { match: /\w+/, words: { keyword: 'let|in' } },
      ],
    },
    quoted: { rest: 'string', rules: [{ match: /"/, as: 'string', back: true }] },
  };
  const text = 'let a = "in here"\nin';
  const pieces = piecesOf(text, grammar);
  assert.equal(pieces.map(piece => piece.text).join(''), text);
  assert.deepEqual(
    pieces.filter(piece => piece.as).map(piece => [piece.text, piece.as]),
    [
      ['let', 'keyword'],
      ['"in here"', 'string'],
      ['in', 'keyword'],
    ],
  );
  /* two states that lead to each other without a letter between them do not go on forever */
  const round: TextGrammar = {
    start: { rules: [{ match: /(?=x)/, to: 'other' }] },
    other: { rules: [{ match: /(?=x)/, to: 'start' }] },
  };
  assert.equal(
    piecesOf('axxb', round)
      .map(piece => piece.text)
      .join(''),
    'axxb',
  );
});
