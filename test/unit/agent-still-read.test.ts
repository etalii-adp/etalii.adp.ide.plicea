/* A function of a tool never leaves a document its tool can no longer read: what it made is refused before it is
   written, in words the agent can go on with. What is wrong in a document that is still read is no reason. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agentForms } from '../../src/core/loader/service/agents';
import { stillRead } from '../../src/core/service/workspace/agent/tools/still-read';
import type { AgentForm } from '../../src/core/platform/service/agent';

const form: AgentForm<unknown> = {
  name: 'made_up',
  about: '',
  read: text => text,
  write: document => String(document),
  unread: document => (String(document).includes('<') ? 'a < that opens nothing' : undefined),
  describe: String,
  functions: [],
};

test('a change after which a document is no longer read is refused, and one of a document that was not read is not', () => {
  assert.equal(stillRead(form, undefined, 'a', 'b'), 'b');
  assert.throws(
    () => stillRead(form, undefined, 'a', 'a < b'),
    /Nothing was changed, because the document could not be read any more after it: a < that opens nothing/,
  );
  assert.equal(stillRead(form, undefined, 'a <', 'a < b'), 'a < b', 'it was not read before either');
  const json: AgentForm<unknown> = { ...form, read: text => JSON.parse(text) as unknown };
  assert.throws(() => stillRead(json, undefined, '{}', '{'), /could not be read any more/);
});

/* the tools whose documents are Markdown, or read line by line: nothing in such a text keeps the rest from being read */
const ANY_TEXT = new Set([
  'markdown',
  'requirements',
  'agent_behavior_model',
  'prompt_queue',
  'spec_kit',
  'claude_project',
  'bookmark',
]);
test('every tool whose document is its text says what keeps it from being read', () => {
  const silent = agentForms()
    .map(([, one]) => one)
    .filter(one => {
      try {
        return !one.unread && one.read('{"<[') === '{"<[';
      } catch {
        return false;
      }
    })
    .map(one => one.name)
    .filter(name => !ANY_TEXT.has(name));
  assert.deepEqual(silent, []);
});
