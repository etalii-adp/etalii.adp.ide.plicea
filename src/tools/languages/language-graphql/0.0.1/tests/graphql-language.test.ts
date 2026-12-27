/* The GraphQL language, by its worker as its package holds it and by the calls a page and the agent make. */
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
  root = await mkdtemp(join(tmpdir(), 'plicea-graphql-language-'));
  work = await packagedWork('language-graphql');
  ask = asking(work);
});
after(async () => {
  languageDisposed(said);
  await rm(root, { recursive: true, force: true });
});

test('it serves GraphQL files wherever Plicea runs, with a language service of its own', () => {
  assert.deepEqual([...named.serves], ['.graphql', '.graphqls']);
  assert.deepEqual([...runsOn], ['web', 'local']);
  assert.equal(said.program, undefined);
  assert.equal(said.builtIn?.tool, 'language-graphql');
  assert.deepEqual([...said.builtIn.offers].sort(), ['complete', 'describe']);
});

const schema = `type Query { feeder(code: String!): Feeder }
"A line that leaves a substation"
type Feeder { code: String! load(unit: String): Float }`;

test('a query is checked for its form, and against the schema where there is one', async () => {
  const query = 'query {\n  feeder(code: "A") { code wrong }\n}\n';
  assert.deepEqual(await ask.found(query), []);
  assert.deepEqual(await ask.found(query, { schema }), ['2:28 Cannot query field "wrong" on type "Feeder".']);
  assert.match(nth(await ask.found('query { feeder( { code } }'), 0), /^1:\d+ Expected Name/);
  assert.deepEqual(await ask.found('# nothing yet\n', { schema }), []);
});

test('a schema is checked as one, and one that cannot be read holds up no query', async () => {
  assert.deepEqual(await ask.found(schema), []);
  assert.equal((await ask.found('type Feeder { code }')).length, 1);
  assert.deepEqual(await ask.found('{ a }', { schema: 'type {' }), []);
});

test('the fields of a type are offered and described', async () => {
  assert.deepEqual(
    [...(await ask.offered('{ feeder(code: "A") { c‸ } }', { schema })).entries()],
    [['code', '{ feeder(code: "A") { code } }']],
  );
  assert.match((await ask.described('{ fee‸der(code: "A") { code } }', { schema })) ?? '', /Query\.feeder.*Feeder/);
  assert.equal(await ask.described('{ fee‸der }'), undefined);
});

test('the agent is told what is wrong in a file nobody has open', async () => {
  await writeFile(join(root, 'wrong.graphql'), '{ feeder { cod } }');
  const host = hostWith(root, said.builtIn?.tool ?? '', work, heard(), {
    'schema.graphql': 'type Query { feeder: Feeder } type Feeder { code: ID }',
  });
  const { marks } = await caller(service, host)<Parameters<typeof foundSaid>[0]>('findings', { path: 'wrong.graphql' });
  assert.equal(marks.length, 1);
  assert.match(nth(marks, 0).message, /Cannot query field "cod"/);
});

test('what it does not know is refused', async () => {
  await assert.rejects(work({ do: 'run', uri: 'file:///asked', text: '' }), /does not answer/);
  await assert.rejects(work(null), /does not answer/);
});
