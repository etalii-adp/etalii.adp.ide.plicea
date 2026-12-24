/* A small coding agent that speaks the Agent Client Protocol over its standard input and output (etalii.adp spec 115,
   T006): it opens one session, answers each prompt with what it was asked and how many prompts it had, reports a tool
   call and asks for a permission, which Plicea refuses, and writes what it was told of that into its answer. Run as
   `node test/support/acp-agent.mjs [--fail | --mcp]`; with --fail it ends at its first prompt. With --mcp it says it
   takes an MCP server over HTTP, and a prompt "call <function> <arguments as JSON>" calls that function of the server
   it was given, and answers with what it answered and how many functions there are. */
import { createInterface } from 'node:readline';

const fail = process.argv.includes('--fail');
const mcp = process.argv.includes('--mcp');
let server = '';
let rpc = 0;
const mcpCall = async (method, params) => {
  const response = await fetch(server, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++rpc, method, params }),
  });
  return (await response.json()).result;
};
const send = message => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
let prompts = 0;
let asked = 1000;
const waiting = new Map();
const ask = (method, params) =>
  new Promise(resolve => {
    const id = ++asked;
    waiting.set(id, resolve);
    send({ id, method, params });
  });
const update = (sessionId, update) => send({ method: 'session/update', params: { sessionId, update } });

for await (const line of createInterface({ input: process.stdin })) {
  if (!line.trim()) {
    continue;
  }
  const message = JSON.parse(line);
  if (!message.method) {
    waiting.get(message.id)?.(message);
    continue;
  }
  const { id, method, params } = message;
  if (method === 'initialize') {
    send({
      id,
      result: {
        protocolVersion: 1,
        agentCapabilities: mcp ? { mcpCapabilities: { http: true } } : {},
        authMethods: [],
        seen: params,
      },
    });
  } else if (method === 'session/new') {
    server = params.mcpServers[0]?.url ?? '';
    send({ id, result: { sessionId: `s-${params.cwd.length}-${params.mcpServers.length}` } });
  } else if (method === 'session/prompt' && mcp) {
    const blocks = params.prompt.map(block => block.text);
    const [, name, args] = /^call (\S+) (.*)$/s.exec(blocks.at(-1)) ?? [];
    await mcpCall('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'fake' } });
    const { tools } = await mcpCall('tools/list', {});
    const called = name ? await mcpCall('tools/call', { name, arguments: JSON.parse(args) }) : undefined;
    update(params.sessionId, { sessionUpdate: 'tool_call', toolCallId: 'm1', title: `mcp: ${name ?? 'none'}` });
    update(params.sessionId, {
      sessionUpdate: 'agent_message_chunk',
      content: {
        type: 'text',
        text: `Told ${blocks.length - 1} before. Functions: ${tools.length}. ${called ? `${called.isError ? 'Refused' : 'Answered'}: ${called.content[0].text}` : ''}`,
      },
    });
    send({ id, result: { stopReason: 'end_turn' } });
  } else if (method === 'session/prompt') {
    if (fail) {
      process.stderr.write('something broke\n');
      process.exit(3);
    }
    prompts++;
    const text = params.prompt.map(block => block.text).join('');
    update(params.sessionId, { sessionUpdate: 'tool_call', toolCallId: `t${prompts}`, title: 'Read the folder' });
    void ask('session/request_permission', {
      sessionId: params.sessionId,
      toolCall: { toolCallId: `t${prompts}` },
      options: [{ optionId: 'yes', name: 'Allow', kind: 'allow_once' }],
    }).then(async answer => {
      const read = await ask('fs/read_text_file', { sessionId: params.sessionId, path: '/etc/hostname' });
      update(params.sessionId, {
        sessionUpdate: 'agent_message_chunk',
        content: { type: 'text', text: `You asked "${text}" (prompt ${prompts}, session ${params.sessionId}). ` },
      });
      update(params.sessionId, {
        sessionUpdate: 'agent_message_chunk',
        content: {
          type: 'text',
          text: `Permission: ${answer.result?.outcome?.outcome}. File: ${read.error ? 'refused' : 'read'}.`,
        },
      });
      send({ id, result: { stopReason: 'end_turn' } });
    });
  }
}
