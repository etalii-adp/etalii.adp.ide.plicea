/* The SPARQL language, by its worker as its package holds it and by the calls a page and the agent make. */
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { languageDisposed, type foundSaid } from '../../../../ide/ide-language/0.0.1/public';
import {
  asking,
  caller,
  heard,
  hostWith,
  packagedWork,
  type Asking,
  type AskWork,
} from '../../../../libraries/library-language-query/0.0.1/tests/support';
import { said, tool as service } from '../service/service';
import { named, runsOn } from '../tool';
import { nth, present } from '../../../../../core/platform/present';

let work: AskWork;
let ask: Asking;
let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-sparql-language-'));
  work = await packagedWork('language-sparql');
  ask = asking(work);
});
after(async () => {
  languageDisposed(said);
  await rm(root, { recursive: true, force: true });
});

test('it serves SPARQL files wherever Plicea runs, with a language service of its own', () => {
  assert.deepEqual([...named.serves], ['.rq', '.sparql']);
  assert.deepEqual([...runsOn], ['web', 'local']);
  assert.equal(said.program, undefined);
  assert.equal(said.builtIn?.tool, 'language-sparql');
  assert.deepEqual([...said.builtIn.offers].sort(), ['complete', 'describe', 'rename', 'uses']);
});

const query = 'PREFIX a: <https://a.example/>\nSELECT ?m WHERE { ?m a a:Meter }\n';

test('what is wrong is said where it is, again after each change of a file', async () => {
  assert.deepEqual(await ask.found(query), []);
  assert.deepEqual(await ask.found(query.replace('a:Meter', 'b:Meter ; b:load ?l')), [
    "1:1 'a' is declared here, but was never used",
    "2:24 'b' is used here, but was never declared",
    "2:34 'b' is used here, but was never declared",
  ]);
  assert.match((await ask.found('SELECT ?m WHERE { ?m a ')).join(' '), /Syntax Error/);
  assert.deepEqual(await ask.found(query), []);
  assert.deepEqual(await ask.found('# nothing yet\n'), []);
});

test('only what fits what is typed is offered', async () => {
  assert.deepEqual([...(await ask.offered('SEL‸')).keys()], ['SELECT']);
  assert.ok((await ask.offered('SELECT ‸ WHERE { ?meter ?b ?c }')).has('?meter'));
  assert.deepEqual(
    [...(await ask.offered('SELECT * WHERE { ?a ?b ?c . FIL‸ }')).entries()],
    [['FILTER', 'SELECT * WHERE { ?a ?b ?c . FILTER () }']],
  );
  const functions = await ask.offered('SELECT * WHERE { ?a ?b ?c . FILTER(strst‸) }');
  assert.deepEqual([...functions.keys()], ['STRSTARTS']);
  const within = await ask.offered('SELECT * WHERE { ?a ?b ?load . FILTER(‸) }');
  assert.ok(within.has('?load') && within.has('ABS'), [...within.keys()].join(' '));
});

test('a keyword is described, and what has no answer is no fault', async () => {
  assert.match((await ask.described('SELECT * WHERE { ?a ?b ?c FILT‸ER(?c > 1) }')) ?? '', /restrict the results/);
  assert.equal(await ask.described(query.replace('a:Meter', 'a:Me‸ter')), undefined);
});

test('a variable is found and renamed, with or without its question mark', async () => {
  const at = { uri: 'file:///asked', text: 'SELECT ?m WHERE { ?m ?b ?c }', position: { line: 0, character: 8 } };
  assert.equal(((await work({ ...at, do: 'uses' })) as unknown[]).length, 2);
  for (const newName of ['meter', '?meter']) {
    const { changes } = (await work({ ...at, do: 'rename', more: { newName } })) as {
      changes: Record<string, Array<{ newText: string }>>;
    };
    assert.deepEqual(
      present(changes[at.uri], 'changes[at.uri]').map(one => one.newText),
      ['?meter', '?meter'],
    );
  }
});

test('the agent is told what is wrong in a file nobody has open', async () => {
  await writeFile(join(root, 'wrong.rq'), 'SELECT ?m WHERE { ?m a b:Meter }');
  const host = hostWith(root, said.builtIn?.tool ?? '', work, heard(), {});
  const { marks } = await caller(service, host)<Parameters<typeof foundSaid>[0]>('findings', { path: 'wrong.rq' });
  assert.equal(marks.length, 1);
  assert.match(nth(marks, 0).message, /never declared/);
});

test('what it does not know is refused', async () => {
  await assert.rejects(work({ do: 'run', uri: 'file:///asked', text: '' }), /does not answer/);
  await assert.rejects(work(null), /does not answer/);
});
