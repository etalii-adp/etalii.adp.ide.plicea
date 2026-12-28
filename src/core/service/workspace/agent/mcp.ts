/* The functions of Plicea (tools.ts) as an MCP server, for a coding agent Plicea hosts through ACP (acp.ts; an
   experiment beyond etalii.adp spec 115, which offered it none). One server for the whole program, started the first
   time an agent is offered it, on this computer's own address alone and at a port the system gives; each session of
   an agent has an address of its own on it, with a secret no other program can guess, and is answered with the
   functions of the person and the project its conversation is in. It speaks the Streamable HTTP transport of MCP,
   answering each request with JSON. A client that asks for it with a GET is kept a stream open, on which it is told
   that the functions of its session are others now (notifications/tools/list_changed): where the tools a project runs
   changed between two questions, as when one is switched off, unloaded or added, it lists them again. A request from
   a web page is refused. */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { randomBytes } from 'node:crypto';
import { annotationsOf } from './tools/agent-tools';
import type { AgentTools } from './tools';
import { base64Of } from '../../../platform/texts/base64';
import { nth, present } from '../../../platform/present';
import { asText } from '../../../platform/texts/as-text';
import { sameText } from '../../../platform/texts/same-text';

/* the versions of MCP this server speaks, the latest first */
const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
/* the most a request may carry */
const MOST_BYTES = 1024 * 1024;

interface Message {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

/* The MCP server through which an outside agent uses the agent functions of the tools of a project. */
export class McpServer {
  private server?: Server | undefined;
  private port?: Promise<number> | undefined;
  private readonly bound = new Map<string, AgentTools>();
  /* the streams the clients of a session keep open to be told on, by the session's secret */
  private readonly streams = new Map<string, Set<ServerResponse>>();

  /** A new address for one session, answered with the functions it is bound to. */
  async open(): Promise<{ token: string; url: string }> {
    const port = await this.listening();
    const token = randomBytes(24).toString('hex');
    return { token, url: `http://127.0.0.1:${port}/mcp/${token}` };
  }
  /** The functions a session's address answers with: those of the question it is asked now. */
  bind(token: string, tools: AgentTools): void {
    const before = this.bound.get(token);
    this.bound.set(token, tools);
    const said = (of: AgentTools): string => JSON.stringify(of.tools.map(tool => [tool.name, tool.description]));
    if (before && said(before) !== said(tools)) {
      this.listChanged(token);
    }
  }
  /** Tells the clients of a session, or of every session, that its functions are others now. */
  listChanged(token?: string): void {
    const message = `event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' })}\n\n`;
    for (const [of, streams] of this.streams) {
      if (!token || sameText(of, token)) {
        for (const stream of streams) {
          stream.write(message);
        }
      }
    }
  }
  close(token: string): void {
    this.bound.delete(token);
    for (const stream of this.streams.get(token) ?? []) {
      stream.end();
    }
    this.streams.delete(token);
  }
  stop(): void {
    for (const streams of this.streams.values()) {
      for (const stream of streams) {
        stream.end();
      }
    }
    this.streams.clear();
    this.bound.clear();
    this.server?.close();
    this.server = undefined;
    this.port = undefined;
  }

  private listening(): Promise<number> {
    return (this.port ??= new Promise<number>((resolve, reject) => {
      const server = createServer((request, response) => void this.answer(request, response));
      server.on('error', reject);
      server.listen(0, '127.0.0.1', () => {
        const address = server.address();
        resolve(typeof address === 'object' && address ? address.port : 0);
      });
      server.unref();
      this.server = server;
    }));
  }

  private async answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const send = (status: number, body?: unknown): void => {
      response.writeHead(status, body === undefined ? {} : { 'content-type': 'application/json' });
      response.end(body === undefined ? undefined : JSON.stringify(body));
    };
    /* a web page that found the port is not answered: only a program on this computer asks without an Origin */
    if (request.headers.origin) {
      send(403);
      return;
    }
    const token = /^\/mcp\/([0-9a-f]{48})$/.exec(nth((request.url ?? '').split('?'), 0))?.[1];
    const tools = token ? this.bound.get(token) : undefined;
    if (!tools) {
      send(404);
      return;
    }
    if (request.method === 'DELETE') {
      send(200);
      return;
    }
    /* the stream a client listens on for what the server tells it unasked (Streamable HTTP, GET) */
    if (request.method === 'GET') {
      if (!String(request.headers.accept ?? '').includes('text/event-stream')) {
        send(405);
        return;
      }
      response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      response.write(': open\n\n');
      const streams =
        this.streams.get(present(token, 'token')) ??
        present(
          this.streams.set(present(token, 'token'), new Set()).get(present(token, 'token')),
          "this.streams.set(present(token, 'token'), new Set()).get(...",
        );
      streams.add(response);
      request.on('close', () => streams.delete(response));
      return;
    }
    if (request.method !== 'POST') {
      send(405);
      return;
    }
    let text = '';
    try {
      for await (const chunk of request) {
        text += String(chunk);
        if (text.length > MOST_BYTES) {
          send(413);
          return;
        }
      }
    } catch {
      send(400);
      return;
    }
    let read: unknown;
    try {
      read = JSON.parse(text);
    } catch {
      send(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'What was sent is not JSON.' } });
      return;
    }
    const messages = (Array.isArray(read) ? read : [read]) as Message[];
    const answers = (await Promise.all(messages.map(message => this.answerOne(tools, message)))).filter(
      (one): one is NonNullable<typeof one> => one !== undefined,
    );
    if (!answers.length) {
      send(202);
      return;
    }
    send(200, Array.isArray(read) ? answers : answers[0]);
  }

  /* one message: a request is answered, a notification or an answer is not */
  private async answerOne(tools: AgentTools, message: Message): Promise<unknown> {
    if (message.id === undefined || message.id === null || !message.method) {
      return undefined;
    }
    const ok = (result: unknown): unknown => ({ jsonrpc: '2.0', id: message.id, result });
    const refused = (code: number, words: string): unknown => ({
      jsonrpc: '2.0',
      id: message.id,
      error: { code, message: words },
    });
    switch (message.method) {
      case 'initialize': {
        const asked = asText(message.params?.protocolVersion);
        return ok({
          protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
          capabilities: { tools: { listChanged: true } },
          serverInfo: { name: 'plicea', title: 'Plicea', version: '0.0.1' },
          instructions: tools.context,
        });
      }
      case 'ping':
        return ok({});
      case 'tools/list':
        return ok({
          tools: tools.tools.map(tool => ({
            name: tool.name,
            ...(tool.title ? { title: tool.title } : {}),
            description: tool.description,
            inputSchema: tool.parameters,
            /* what calling it does, as MCP's tool annotations say it: a client may let a reading through unasked and
               ask before a removal */
            ...(tool.effect
              ? {
                  annotations: {
                    ...(tool.title ? { title: tool.title } : {}),
                    ...annotationsOf(tool.effect, !!tool.openWorld),
                  },
                }
              : {}),
          })),
        });
      case 'tools/call': {
        const name = asText(message.params?.name);
        const args = message.params?.arguments;
        const answer = await tools.run(
          name,
          typeof args === 'object' && args !== null ? (args as Record<string, unknown>) : {},
        );
        return ok({
          content: [
            { type: 'text', text: answer.said },
            ...(answer.file
              ? [
                  {
                    type: 'resource',
                    resource: {
                      uri: `file:///${encodeURIComponent(answer.file.name)}`,
                      mimeType: answer.file.mediaType,
                      blob: base64Of(answer.file.bytes),
                    },
                  },
                ]
              : []),
          ],
          isError: !!answer.failed,
        });
      }
      default:
        return refused(-32601, `Plicea's MCP server answers no ${message.method}.`);
    }
  }
}
