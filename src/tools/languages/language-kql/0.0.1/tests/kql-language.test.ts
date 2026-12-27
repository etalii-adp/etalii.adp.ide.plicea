/* The KQL language, by its worker as its package holds it and by the calls a page and the agent make. */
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
  root = await mkdtemp(join(tmpdir(), 'plicea-kql-language-'));
  work = await packagedWork('language-kql');
  ask = asking(work);
});
after(async () => {
  languageDisposed(said);
  await rm(root, { recursive: true, force: true });
});

test('it serves KQL files wherever Plicea runs, with a language service of its own', () => {
  assert.deepEqual([...named.serves], ['.kql', '.csl']);
  assert.deepEqual([...runsOn], ['web', 'local']);
  assert.equal(said.program, undefined);
  assert.equal(said.builtIn?.tool, 'language-kql');
  assert.deepEqual([...said.builtIn.offers].sort(), ['complete', 'describe']);
});

const schema = '.create table Readings (at: datetime, feeder: string, load: real)\n';

test('a table nobody described is no mistake, and one the schema does not have is', async () => {
  assert.deepEqual(await ask.found('Readings\n| where load > 3\n| take 5\n'), []);
  assert.deepEqual(await ask.found('Readings | where load > 3', { schema }), []);
  assert.match(nth(await ask.found('Reading | take 1', { schema }), 0), /^1:1 The name 'Reading' does not refer/);
  assert.match(nth(await ask.found('Readings\n| where lod > 3', { schema }), 0), /^2:9 The name 'lod' does not refer/);
  assert.match(nth(await ask.found('Readings | wher load > 3'), 0), /^1:12 Query operator expected/);
  assert.deepEqual(await ask.found(schema), []);
  assert.deepEqual(await ask.found('// nothing yet\n'), []);
});

test('tables, columns, operators and functions are offered where they fit', async () => {
  assert.deepEqual([...(await ask.offered('Re‸', { schema })).entries()], [['Readings', 'Readings']]);
  assert.deepEqual([...(await ask.offered('Readings | wh‸', { schema })).entries()], [['where', 'Readings | where']]);
  assert.equal((await ask.offered('Readings | where lo‸', { schema })).get('load'), 'Readings | where load');
  const functions = await ask.offered('Readings | summarize av‸', { schema });
  assert.equal(functions.get('avg(expr)'), 'Readings | summarize avg()');
});

test('a column and a function are described', async () => {
  assert.equal(await ask.described('Readings | where lo‸ad > 3', { schema }), 'load: real');
  assert.match((await ask.described('Readings | summarize co‸unt()', { schema })) ?? '', /count\(\): long/);
});

test('the agent is told what is wrong in a file nobody has open', async () => {
  await writeFile(join(root, 'wrong.kql'), 'Reading | take 1');
  const host = hostWith(root, said.builtIn?.tool ?? '', work, heard(), {
    'schema.kql': '.create table Readings (at: datetime)',
  });
  const { marks } = await caller(service, host)<Parameters<typeof foundSaid>[0]>('findings', { path: 'wrong.kql' });
  assert.equal(marks.length, 1);
  assert.match(nth(marks, 0).message, /'Reading' does not refer/);
});

test('what it does not know is refused', async () => {
  await assert.rejects(work({ do: 'run', uri: 'file:///asked', text: '' }), /does not answer/);
  await assert.rejects(work(null), /does not answer/);
});
