/* The PromQL language, by its worker as its package holds it and by the calls a page and the agent make. */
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
  root = await mkdtemp(join(tmpdir(), 'plicea-promql-language-'));
  work = await packagedWork('language-promql');
  ask = asking(work);
});
after(async () => {
  languageDisposed(said);
  await rm(root, { recursive: true, force: true });
});

test('it serves PromQL files wherever Plicea runs, with a language service of its own', () => {
  assert.deepEqual([...named.serves], ['.promql']);
  assert.deepEqual([...runsOn], ['web', 'local']);
  assert.equal(said.program, undefined);
  assert.equal(said.builtIn?.tool, 'language-promql');
  assert.deepEqual([...said.builtIn.offers].sort(), ['complete', 'describe']);
});

test('what is wrong is said where it is, a query that ends too early included', async () => {
  assert.deepEqual(await ask.found('# load\nsum by (feeder) (rate(meter_load_total[5m]))\n'), []);
  assert.deepEqual(await ask.found('rate(meter_load_total)'), [
    '1:6 expected type matrix in call to function "rate", got vector',
  ]);
  assert.deepEqual(await ask.found('sum(rate(up[5m])'), ['1:17 The query is not complete here.']);
  assert.deepEqual(await ask.found('# nothing yet\n'), []);
});

test('functions, durations and the names the text uses are offered where they fit', async () => {
  assert.deepEqual([...(await ask.offered('ra‸')).keys()].sort(), ['rad', 'range', 'rate']);
  assert.equal((await ask.offered('sum(rate(meter_load[5m])) / me‸')).get('meter_load')?.slice(-10), 'meter_load');
  assert.ok((await ask.offered('up / ‸')).has('rate'));
  assert.ok((await ask.offered('sum by (job) (‸rate(up[5m]))')).has('rate'));
  assert.equal((await ask.offered('# ra‸')).size, 0);
  assert.ok((await ask.offered('up[5‸]')).has('m'));
  assert.deepEqual([...(await ask.offered('up{job="a", zone!="b"} / up{jo‸}')).keys()], ['job']);
  assert.deepEqual([...(await ask.offered('sum by (job) (up) / sum by (‸) (up)')).keys()], ['job']);
});

test('a function and an aggregation are described', async () => {
  assert.match((await ask.described('ra‸te(up[5m])')) ?? '', /per-second increase/);
  assert.match((await ask.described('su‸m(up)')) ?? '', /sum over dimensions/);
  assert.equal(await ask.described('u‸p'), undefined);
});

test('the agent is told what is wrong in a file nobody has open', async () => {
  await writeFile(join(root, 'wrong.promql'), 'rate(up)');
  const host = hostWith(root, said.builtIn?.tool ?? '', work, heard(), {});
  const { marks } = await caller(service, host)<Parameters<typeof foundSaid>[0]>('findings', { path: 'wrong.promql' });
  assert.equal(marks.length, 1);
  assert.match(nth(marks, 0).message, /expected type matrix/);
});

test('what it does not know is refused', async () => {
  await assert.rejects(work({ do: 'run', uri: 'file:///asked', text: '' }), /does not answer/);
  await assert.rejects(work(null), /does not answer/);
});
