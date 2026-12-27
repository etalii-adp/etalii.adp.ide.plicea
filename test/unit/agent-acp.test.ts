/* Option B (etalii.adp spec 115, SC-002): a coding agent that speaks ACP is started with the command and arguments that
   were set, one session for a conversation, opened in the project's folder with no MCP server; a question and a
   follow-up get their answers in that session, the tool calls it reports are the steps, and what it asks of Plicea, a
   permission or a file, is refused. A program that ends says so. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, test } from 'node:test';
import { AcpSessions } from '../../src/core/service/workspace/agent/acp-sessions';

const AGENT = resolve('test/support/acp-agent.mjs');
const sessions = new AcpSessions();
after(() => {
  sessions.stopAll();
});
const folder = process.cwd();
const settings = { command: process.execPath, arguments: `${AGENT}\n` };

test('a question and a follow-up are answered in one session, and what the agent asks of Plicea is refused', async () => {
  const told: string[] = [];
  const first = await sessions.ask('c1', settings, folder, 'What is here?', text => told.push(text));
  /* what the agent says is told as it comes: the step first, then each part of its words */
  assert.equal(told.at(-1), first.text);
  assert.ok(told.length >= 3, `told ${told.length} times`);
  assert.ok(present(told[1], 'told[1]').length < first.text.length);
  assert.equal(
    first.text,
    `You asked "What is here?" (prompt 1, session s-${folder.length}-0). Permission: cancelled. File: refused.`,
  );
  assert.deepEqual(first.steps, [`Asked ${process.execPath} through ACP`, 'Read the folder']);
  const second = await sessions.ask('c1', settings, folder, 'And then?');
  assert.match(second.text, /prompt 2, session/);
  /* another conversation is another session */
  const other = await sessions.ask('c2', settings, folder, 'Hi');
  assert.match(other.text, /prompt 1, session/);
});

test('an agent that ends is said to have ended, with what it wrote, and the next question starts it again', async () => {
  const ended = await sessions.ask('c3', { command: process.execPath, arguments: `${AGENT}\n--fail` }, folder, 'Hi');
  assert.match(ended.text, /ended with code 3\. It said: something broke/);
  const again = await sessions.ask('c3', settings, folder, 'Hi');
  assert.match(again.text, /prompt 1/);
});

test('a command that cannot be started is said so', async () => {
  const none = await sessions.ask('c4', { command: 'no-such-agent-plicea', arguments: '' }, folder, 'Hi');
  assert.match(none.text, /no-such-agent-plicea could not be started/);
});
