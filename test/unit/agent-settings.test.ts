/* The agent's settings (etalii.adp spec 114): the levels each may be set at, the values each takes, and what holds of
   one, which is nothing where no level sets it, since none has a default. The page and the program go by the same
   rules (src/core/storage/rules.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AGENT_API,
  AGENT_ARGUMENTS,
  AGENT_COMMAND,
  AGENT_CONNECTION,
  AGENT_ENDPOINT,
  AGENT_KEY,
  AGENT_MODEL,
  AGENT_SERVER_TOOLS,
  AGENT_SETTINGS,
  AGENT_TOOL_SEARCH,
  AGENT_WEB_SEARCH,
  agentHolds,
  agentValueRefused,
  notSettableWhy,
  settableAt,
} from '../../src/core/storage/rules';

test('a command, its arguments, the address of an API and a key are never set by a project', () => {
  for (const key of [AGENT_COMMAND, AGENT_ARGUMENTS, AGENT_ENDPOINT, AGENT_KEY]) {
    assert.equal(settableAt(key, 'project'), false, key);
    assert.notEqual(notSettableWhy(key, 'project'), '', key);
  }
  for (const key of [AGENT_CONNECTION, AGENT_API, AGENT_MODEL]) {
    assert.equal(settableAt(key, 'project'), true, key);
  }
  /* the key is kept with the person or at the host instance, nowhere else */
  assert.deepEqual(
    (['host', 'user', 'workspace', 'project'] as const).filter(level => settableAt(AGENT_KEY, level)),
    ['host', 'user'],
  );
  /* every other setting may be set at every level */
  assert.equal(settableAt('appearance.theme', 'project'), true);
});

test('an https or an http address is an address of an API', () => {
  assert.equal(agentValueRefused(AGENT_ENDPOINT, 'https://api.anthropic.com'), '');
  assert.equal(agentValueRefused(AGENT_ENDPOINT, 'http://localhost:11434/v1'), '');
  assert.equal(agentValueRefused(AGENT_ENDPOINT, 'http://127.0.0.1:1234'), '');
  /* a model served on a computer of the local network, over plain http as well */
  assert.equal(agentValueRefused(AGENT_ENDPOINT, 'http://10.0.1.150:12345/v1'), '');
  assert.equal(agentValueRefused(AGENT_ENDPOINT, 'http://example.com'), '');
  assert.notEqual(agentValueRefused(AGENT_ENDPOINT, 'https://name:word@example.com'), '');
  assert.notEqual(agentValueRefused(AGENT_ENDPOINT, 'file:///etc/passwd'), '');
  assert.notEqual(agentValueRefused(AGENT_ENDPOINT, 'no address'), '');
});

test('a connection and an API are one of those offered, and nothing is empty', () => {
  assert.equal(agentValueRefused(AGENT_CONNECTION, 'api'), '');
  assert.equal(agentValueRefused(AGENT_CONNECTION, 'acp'), '');
  assert.notEqual(agentValueRefused(AGENT_CONNECTION, 'mcp-client'), '');
  for (const api of ['anthropic', 'openai', 'gemini', 'openai-compatible']) {
    assert.equal(agentValueRefused(AGENT_API, api), '');
  }
  assert.notEqual(agentValueRefused(AGENT_API, 'other'), '');
  assert.notEqual(agentValueRefused(AGENT_MODEL, '  '), '');
  assert.notEqual(agentValueRefused(AGENT_COMMAND, 'claude\nrm -rf'), '');
  assert.equal(agentValueRefused(AGENT_ARGUMENTS, '--acp\n--verbose'), '');
  assert.notEqual(agentValueRefused(AGENT_MODEL, true), '');
});

test('nothing holds of a setting no level sets: there is no default', () => {
  for (const setting of AGENT_SETTINGS) {
    assert.equal(agentHolds(setting.key, {}), undefined, setting.key);
  }
});

test('the most specific level that may set a setting holds, and one that may not, or holds no value of it, is passed over', () => {
  assert.deepEqual(agentHolds(AGENT_MODEL, { host: 'a', user: 'b', workspace: 'c', project: 'd' }), {
    value: 'd',
    from: 'project',
  });
  assert.deepEqual(agentHolds(AGENT_COMMAND, { user: 'claude-code-acp', project: 'evil' }), {
    value: 'claude-code-acp',
    from: 'user',
  });
  assert.equal(agentHolds(AGENT_COMMAND, { project: 'evil' }), undefined);
  assert.deepEqual(agentHolds(AGENT_ENDPOINT, { host: 'https://a.example', workspace: 'not an address' }), {
    value: 'https://a.example',
    from: 'host',
  });
  assert.deepEqual(agentHolds(AGENT_KEY, { host: 'k1', workspace: 'k2' }), { value: 'k1', from: 'host' });
});

test('a server tool of Anthropic is switched on or off, and is off where no level switches it on', () => {
  for (const key of AGENT_SERVER_TOOLS) {
    assert.equal(agentValueRefused(key, true), '');
    assert.equal(agentValueRefused(key, false), '');
    assert.notEqual(agentValueRefused(key, 'true'), '');
    assert.equal(settableAt(key, 'project'), true);
    assert.equal(agentHolds(key, {}), undefined);
    assert.deepEqual(agentHolds(key, { user: true, project: false }), { value: 'false', from: 'project' });
    assert.deepEqual(agentHolds(key, { user: true }), { value: 'true', from: 'user' });
  }
  assert.deepEqual(AGENT_SERVER_TOOLS, [AGENT_WEB_SEARCH, 'agent.model.webFetch', 'agent.model.codeExecution']);
  assert.ok(AGENT_SETTINGS.filter(one => one.api === 'anthropic').every(one => one.when === 'api'));
});

test('tool search is switched on or off, with Anthropic Messages alone, and is on where no level switches it off', () => {
  assert.equal(agentValueRefused(AGENT_TOOL_SEARCH, false), '');
  assert.notEqual(agentValueRefused(AGENT_TOOL_SEARCH, 'false'), '');
  assert.equal(agentHolds(AGENT_TOOL_SEARCH, {}), undefined);
  assert.deepEqual(agentHolds(AGENT_TOOL_SEARCH, { user: false }), { value: 'false', from: 'user' });
  assert.deepEqual(
    AGENT_SETTINGS.find(one => one.key === AGENT_TOOL_SEARCH),
    {
      key: AGENT_TOOL_SEARCH,
      levels: ['host', 'user', 'workspace', 'project'],
      secret: false,
      when: 'api',
      api: 'anthropic',
    },
  );
});
