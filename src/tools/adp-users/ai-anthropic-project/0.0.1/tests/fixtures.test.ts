/* The Claude Project Viewer over its fixtures (etalii.adp spec 119, T015): a Claude Code folder on disk, read as the
   program reads it, and what the Compliance API and Managed Agents answer, as recorded in tests/fixtures. Each source
   turns them into the same projects, threads and messages. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ComplianceSource } from '../service/calls/compliance';
import { LocalSource } from '../service/calls/local-source';
import { ManagedSource } from '../service/calls/managed';
import { FIXTURES as HERE, fixtureIo, type Answers } from './fixture-io';
import { nth, present } from '../../../../../core/platform/present';

const answersOf = (name: string): Answers => JSON.parse(readFileSync(`${HERE}/${name}`, 'utf8')) as Answers;

test('the Claude Code folder of the fixtures: two projects, four sessions, the lines that are no message passed by', async () => {
  const source = new LocalSource(fixtureIo(), `${HERE}/claude`, 'claude');
  const projects = await source.projects();
  assert.deepEqual(projects.map(one => one.name).sort(), ['/home/me/notes', '/home/me/shop']);
  const shop = await source.threads('-home-me-shop');
  assert.equal(shop.length, 2);
  const fix = present(
    shop.find(one => one.id.endsWith('0001')),
    "shop.find(one => one.id.endsWith('0001'))",
  );
  assert.equal(fix.title, 'Fix the checkout total');
  assert.equal(fix.model, 'claude-opus-5-5');
  const read = await source.messages('-home-me-shop', fix.id);
  assert.deepEqual(
    read.items.map(one => one.role),
    ['user', 'assistant', 'tool', 'assistant'],
  );
  assert.deepEqual(
    nth(read.items, 1).parts.map(part => part.kind),
    ['text', 'tool'],
  );
  const emptyBasket = present(
    shop.find(one => one.id.endsWith('0002')),
    "shop.find(one => one.id.endsWith('0002'))",
  );
  assert.equal(emptyBasket.title, 'Add a test for the empty basket');
  const half = await source.messages('-home-me-shop', emptyBasket.id);
  /* the side agent's line is not shown, and the last line, not yet whole, waits */
  assert.deepEqual(
    half.items.map(one => one.id),
    ['b1', 'b2', 'b3'],
  );
  assert.ok(nth(half.items, 2).parts.some(part => part.kind === 'tool' && part.failed));
  const notes = await source.threads('-home-me-notes');
  const tidy = present(
    notes.find(one => one.id.endsWith('0004')),
    "notes.find(one => one.id.endsWith('0004'))",
  );
  assert.deepEqual(
    (await source.messages('-home-me-notes', tidy.id)).items.map(one => one.id),
    ['d1', 'd2'],
  );
});

test('the Compliance API of the fixtures: projects over two pages, a project’s chats newest first, a chat’s messages', async () => {
  const source = new ComplianceSource(
    fixtureIo(answersOf('compliance.json')).ask,
    'sk-ant-admin-test',
    undefined,
    60_000,
  );
  assert.deepEqual(
    (await source.projects()).map(one => one.name),
    ['Roadmap', 'Support answers'],
  );
  const chats = await source.threads('proj_01');
  assert.deepEqual(
    chats.map(one => [one.id, one.title]),
    [
      ['chat_01', 'Quarter plan'],
      ['chat_02', 'Untitled chat'],
    ],
  );
  assert.equal(nth(chats, 0).href, 'https://claude.ai/chat/chat_01');
  const read = await source.messages('proj_01', 'chat_01');
  assert.deepEqual(
    read.items.map(one => one.role),
    ['user', 'assistant'],
  );
  assert.equal(read.cursor, 'msg_02');
});

test('Managed Agents of the fixtures: an agent’s sessions, their events, and what its stream tells', async () => {
  const stream = readFileSync(`${HERE}/managed-stream.txt`, 'utf8');
  const source = new ManagedSource(fixtureIo(answersOf('managed.json'), stream).ask, 'sk-ant-test', false);
  assert.deepEqual(
    (await source.projects()).map(one => one.name),
    ['Reviewer'],
  );
  assert.deepEqual(
    (await source.threads('agent_01')).map(one => [one.id, one.state]),
    [
      ['sesn_01', 'running'],
      ['sesn_02', 'idle'],
    ],
  );
  assert.deepEqual(
    (await source.messages('agent_01', 'sesn_01')).items.map(one => one.id),
    ['evt_01', 'evt_02', 'evt_03'],
  );
  const told: string[] = [];
  const stop = source.watch('agent_01', 'sesn_01', topic => told.push(topic));
  await new Promise(done => setTimeout(done, 50));
  stop();
  assert.ok(told.includes('messages:sesn_01'));
  assert.ok(told.includes('threads'));
});
