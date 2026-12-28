/* The Cypher language, by its worker as its package holds it and by the calls a page and the agent make. */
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
import { nth } from '../../../../../core/platform/present';

let work: AskWork;
let ask: Asking;
let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-cypher-language-'));
  work = await packagedWork('language-cypher');
  ask = asking(work);
});
after(async () => {
  languageDisposed(said);
  await rm(root, { recursive: true, force: true });
});

test('it serves Cypher files wherever Plicea runs, with a language service of its own', () => {
  assert.deepEqual([...named.serves], ['.cypher', '.cyp']);
  assert.deepEqual([...runsOn], ['web', 'local']);
  assert.equal(said.program, undefined);
  assert.equal(said.builtIn?.tool, 'language-cypher');
  assert.deepEqual([...said.builtIn.offers].sort(), ['complete', 'describe']);
});

test('what is wrong is said where it is', async () => {
  assert.deepEqual(await ask.found('MATCH (m:Meter)\nRETURN m;\nMATCH (f) RETURN f;\n'), []);
  assert.deepEqual(await ask.found('MATCH (m:Meter)\nRETURN n'), ['2:8 Variable `n` not defined']);
  assert.match(nth(await ask.found('MATCH (m:Meter RETURN m'), 0), /^1:16 Expected any of/);
  assert.deepEqual(await ask.found('// nothing yet\n'), []);
});

test('the names the text uses are offered where they fit, and nothing of any other database', async () => {
  const text = 'MATCH (m:Meter)-[:FED_BY]->(f:Feeder) WHERE m.load > 1 AND f.name = "A" ';
  assert.deepEqual([...(await ask.offered(`${text}MATCH (x:‸`)).keys()].sort(), ['Feeder', 'Meter']);
  assert.deepEqual([...(await ask.offered(`${text}MATCH (m)-[:‸`)).keys()], ['FED_BY']);
  assert.deepEqual([...(await ask.offered(`${text}RETURN m.‸`)).keys()].sort(), ['load', 'name']);
  assert.equal((await ask.offered('MATCH (m:Meter) RET‸')).get('RETURN'), 'MATCH (m:Meter) RETURN');
  assert.ok((await ask.offered('MATCH (m:Meter) RETURN coal‸')).has('coalesce'));
  assert.equal((await ask.offered('RETURN apoc‸')).size, 0);
});

test('a function of Neo4j is described', async () => {
  assert.match((await ask.described('MATCH (m) RETURN cou‸nt(m)')) ?? '', /number of values or rows/);
  assert.equal(await ask.described('MA‸TCH (m) RETURN m'), undefined);
});

test('the agent is told what is wrong in a file nobody has open', async () => {
  await writeFile(join(root, 'wrong.cypher'), 'MATCH (m) RETURN n');
  const host = hostWith(root, said.builtIn?.tool ?? '', work, heard(), {});
  const { marks } = await caller(service, host)<Parameters<typeof foundSaid>[0]>('findings', { path: 'wrong.cypher' });
  assert.equal(marks.length, 1);
  assert.match(nth(marks, 0).message, /not defined/);
});

test('what it does not know is refused', async () => {
  await assert.rejects(work({ do: 'run', uri: 'file:///asked', text: '' }), /does not answer/);
  await assert.rejects(work(null), /does not answer/);
});
