/* The functions of Plicea as an MCP server for a coding agent (src/core/service/workspace/agent/mcp.ts; an experiment):
   each session has an address of its own with a secret in it, answers MCP's requests with JSON, and a web page, an
   address nobody was given and a closed one are refused. */
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { McpServer } from '../../src/core/service/workspace/agent/mcp';
import type { AgentTools } from '../../src/core/service/workspace/agent/tools';

const mcp = new McpServer();
after(() => mcp.stop());
const tools: AgentTools = {
  context: 'You can change diagrams.',
  tools: [
    {
      name: 'list_documents',
      description: 'Lists them.',
      parameters: { type: 'object', properties: {} },
      run: async () => ({ said: 'none' }),
    },
    {
      name: 'remove_thing',
      title: 'Remove a thing',
      effect: { does: 'removes' },
      description: 'Takes a thing away.',
      parameters: { type: 'object', properties: {} },
      run: async () => ({ said: 'gone' }),
    },
  ],
  run: async (name, args) =>
    name === 'list_documents'
      ? { said: `none, asked with ${JSON.stringify(args)}` }
      : { said: `No ${name}.`, failed: true },
};
const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

test('a session’s address answers initialize, tools/list and tools/call, and a notification with nothing', async () => {
  const { token, url } = await mcp.open();
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/mcp\/[0-9a-f]{48}$/);
  mcp.bind(token, tools);
  const init = (await (
    await post(url, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } })
  ).json()) as {
    result: { protocolVersion: string; instructions: string; capabilities: unknown };
  };
  assert.deepEqual([init.result.protocolVersion, init.result.instructions], ['2025-03-26', 'You can change diagrams.']);
  assert.equal((await post(url, { jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  const listed = (await (await post(url, { jsonrpc: '2.0', id: 2, method: 'tools/list' })).json()) as {
    result: { tools: { name: string; inputSchema: unknown }[] };
  };
  assert.deepEqual(listed.result.tools, [
    { name: 'list_documents', description: 'Lists them.', inputSchema: { type: 'object', properties: {} } },
    /* a function that says what calling it does is listed with its title and MCP's tool annotations */
    {
      name: 'remove_thing',
      title: 'Remove a thing',
      description: 'Takes a thing away.',
      inputSchema: { type: 'object', properties: {} },
      annotations: {
        title: 'Remove a thing',
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
  ]);
  const both = (await (
    await post(url, [
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'list_documents', arguments: { a: 1 } } },
      { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'nothing' } },
    ])
  ).json()) as { id: number; result: { content: { text: string }[]; isError: boolean } }[];
  assert.deepEqual(
    both.map(one => [one.id, one.result.content[0]!.text, one.result.isError]),
    [
      [3, 'none, asked with {"a":1}', false],
      [4, 'No nothing.', true],
    ],
  );
  const unknown = (await (await post(url, { jsonrpc: '2.0', id: 5, method: 'resources/list' })).json()) as {
    error: { code: number };
  };
  assert.equal(unknown.error.code, -32601);
});

test('a web page, an address nobody was given, and a closed one are refused', async () => {
  const { token, url } = await mcp.open();
  mcp.bind(token, tools);
  assert.equal(
    (await post(url, { jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'https://example.test' })).status,
    403,
  );
  assert.equal(
    (await post(url.replace(/[0-9a-f]{48}$/, '0'.repeat(48)), { jsonrpc: '2.0', id: 1, method: 'ping' })).status,
    404,
  );
  assert.equal((await fetch(url)).status, 405);
  mcp.close(token);
  assert.equal((await post(url, { jsonrpc: '2.0', id: 1, method: 'ping' })).status, 404);
});
