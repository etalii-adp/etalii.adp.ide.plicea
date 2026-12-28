/* The SQL language, by its worker as its package holds it and by the calls a page and the agent make. */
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
import { leading, nth } from '../../../../../core/platform/present';

let work: AskWork;
let ask: Asking;
let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-sql-language-'));
  work = await packagedWork('language-sql');
  ask = asking(work);
});
after(async () => {
  languageDisposed(said);
  await rm(root, { recursive: true, force: true });
});

test('it serves SQL files wherever Plicea runs, with a language service of its own', () => {
  assert.deepEqual([...named.serves], ['.sql']);
  assert.deepEqual([...runsOn], ['web', 'local']);
  assert.equal(said.program, undefined);
  assert.equal(said.builtIn?.tool, 'language-sql');
  assert.deepEqual([...said.builtIn.offers].sort(), ['complete', 'describe']);
});

const schema = `create table meters (id bigint primary key, feeder varchar(20), load numeric(8, 2));
create table silver.feeders (code varchar(20), region text);
create view busy as select m.id as meter, load from meters m;`;

test('what is wrong is said where it is, by the dialect of the text', async () => {
  assert.deepEqual(await ask.found('select id from meters;\n'), []);
  assert.deepEqual(await ask.found('-- nothing yet\n'), []);
  const [wrong, ...others] = leading(await ask.found('select 1;\nselect from where;\n'), 1);
  assert.match(wrong, /^2:8 'from' is not valid at this position/);
  assert.deepEqual(others, []);
  /* a text of MySQL is one where the setting or its first line says so */
  const mysql = 'insert into meters set id = 1;';
  assert.notDeepEqual(await ask.found(mysql), []);
  assert.deepEqual(await ask.found(mysql, { dialect: 'mysql' }), []);
  assert.deepEqual(await ask.found(`-- dialect: mysql\n${mysql}`), []);
});

test('the tables and columns of the schema are offered where they fit', async () => {
  const tables = await ask.offered('select * from ‸', { schema });
  assert.deepEqual([...tables.keys()].slice(0, 3), ['meters', 'silver.feeders', 'busy']);
  assert.deepEqual([...(await ask.offered('select m.‸ from meters m', { schema })).keys()], ['id', 'feeder', 'load']);
  assert.deepEqual([...(await ask.offered('select b.‸ from busy b', { schema })).keys()], ['meter', 'load']);
  assert.deepEqual([...(await ask.offered('select silver.f‸ from meters', { schema })).keys()], ['feeders']);
  assert.equal(
    (await ask.offered('select id from meters where fe‸', { schema })).get('feeder'),
    'select id from meters where feeder',
  );
  /* without a schema, the columns are those the text uses */
  assert.deepEqual([...(await ask.offered('select m.id, m.load, m.‸ from meters m')).keys()], ['id', 'load']);
});

test('keywords are offered as the person writes them, and nothing in a comment or a text', async () => {
  assert.deepEqual([...(await ask.offered('sel‸')).keys()], ['select']);
  assert.deepEqual([...(await ask.offered('SEL‸')).keys()], ['SELECT']);
  assert.ok((await ask.offered('select 1;\n‸')).has('select'));
  assert.equal((await ask.offered('select 1 -- fr‸', { schema })).size, 0);
  assert.equal((await ask.offered("select 'me‸", { schema })).size, 0);
});

test('a function, a table and a column are described', async () => {
  assert.match((await ask.described('select co‸unt(*) from meters', { schema })) ?? '', /How many rows/);
  assert.match((await ask.described('select id from me‸ters', { schema })) ?? '', /`feeder` varchar\(20\)/);
  assert.match((await ask.described('select m.lo‸ad from meters m', { schema })) ?? '', /numeric\(8,\s*2\)/);
  assert.equal(await ask.described('sel‸ect 1', { schema }), undefined);
});

test('the agent is told what is wrong in a file nobody has open', async () => {
  await writeFile(join(root, 'wrong.sql'), 'select from meters;\n');
  const host = hostWith(root, said.builtIn?.tool ?? '', work, heard(), {});
  const { marks } = await caller(service, host)<Parameters<typeof foundSaid>[0]>('findings', { path: 'wrong.sql' });
  assert.equal(marks.length, 1);
  assert.match(nth(marks, 0).message, /not valid at this position/);
});

test('what it does not know is refused', async () => {
  await assert.rejects(work({ do: 'run', uri: 'file:///asked', text: '' }), /does not answer/);
  await assert.rejects(work(null), /does not answer/);
});
