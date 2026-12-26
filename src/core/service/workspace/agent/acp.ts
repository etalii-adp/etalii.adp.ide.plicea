/* Option B (etalii.adp spec 115, T004): Plicea hosts a coding agent that runs on the person's computer and speaks the
   Agent Client Protocol (ACP) over its standard input and output, one JSON-RPC 2.0 message on each line. One
   conversation is one session of one program, started with the command and arguments that were set, opened in the
   project's folder, and kept while Plicea runs (FR-013); a question is a prompt in it, and what the agent says while it
   works on it is the answer, the tool calls it reports the answer's steps (FR-014). Plicea offers the agent no file
   system and no terminal, and every permission the agent asks for is refused (FR-018, FR-019). Beyond FR-017, as an
   experiment, it offers its own functions (tools.ts) as an MCP server (mcp.ts), where the agent says it takes one
   over HTTP, and tells the agent what it is told of them before the first question, and again when that changes. A program that ends, or a prompt that takes too long, ends the answer with words that say so (FR-015), and
   every program is ended when Plicea ends (FR-016). */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import type { Answer } from './conversations';
import { McpServer } from './mcp';
import type { AgentTools } from './tools';
import { present } from '../../../platform/present';
import { asText } from '../../../platform/as-text';

export interface AcpSettings {
  command: string;
  /* one on each line, as they were set */
  arguments: string;
}
/* the version of ACP Plicea speaks */
export const ACP_VERSION = 1;
/* how long an agent may take to start a session, and to answer a question */
export const START_MS = 60_000;
export const PROMPT_MS = 600_000;
/* how much of what an agent wrote to its error output an answer shows */
const SAID = 400;

interface Pending {
  resolve: (result: unknown) => void;
  reject: (error: Error) => void;
}
interface Turn {
  text: string;
  steps: string[];
  /* told what was said so far, as it comes */
  partial: (text: string, steps: readonly string[]) => void;
}

/* the arguments as they were set: one on each line, empty lines left out */
export const argumentsOf = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

/** One program of a coding agent and the session it keeps for one conversation. */
class Session {
  private readonly child: ChildProcessWithoutNullStreams;
  private readonly pending = new Map<number, Pending>();
  private next = 1;
  private buffer = '';
  private errors = '';
  private ended: string | null = null;
  private turn: Turn | null = null;
  private sessionId = '';
  /* whether the agent took Plicea's MCP server, and what it was last told of Plicea's functions */
  private offered = false;
  private told = '';
  /* settles once the program has opened its session */
  private started: Promise<void> = Promise.resolve();

  private constructor(
    readonly key: string,
    settings: AcpSettings,
    folder: string,
    private readonly mcp?: { url: string },
  ) {
    this.child = spawn(settings.command, argumentsOf(settings.arguments), {
      cwd: folder,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    this.child.stdout.setEncoding('utf8');
    this.child.stderr.setEncoding('utf8');
    this.child.stdout.on('data', (chunk: string) => {
      this.read(chunk);
    });
    this.child.stderr.on('data', (chunk: string) => {
      this.errors = (this.errors + chunk).slice(-4 * SAID);
    });
    this.child.on('error', error => {
      this.end(`${settings.command} could not be started: ${error.message}`);
    });
    this.child.on('exit', (code, signal) => {
      this.end(`${settings.command} ended${signal ? ` (${signal})` : code === null ? '' : ` with code ${code}`}.`);
    });
    /* a write to a program that is gone is said by its end */
    this.child.stdin.on('error', () => {
      /* nothing to do */
    });
  }
  /** Starts the program and asks it for a session, which every question waits for. */
  static open(key: string, settings: AcpSettings, folder: string, mcp?: { url: string }): Session {
    const session = new Session(key, settings, folder, mcp);
    session.started = session.start(folder);
    return session;
  }

  private async start(folder: string): Promise<void> {
    const initialized = (await this.request(
      'initialize',
      {
        protocolVersion: ACP_VERSION,
        clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
        clientInfo: { name: 'plicea', title: 'Plicea' },
      },
      START_MS,
    )) as { agentCapabilities?: { mcpCapabilities?: { http?: boolean } } } | undefined;
    this.offered = !!this.mcp && initialized?.agentCapabilities?.mcpCapabilities?.http === true;
    const mcpServers = this.offered
      ? [{ type: 'http', name: 'plicea', url: present(this.mcp, 'this.mcp').url, headers: [] }]
      : [];
    const opened = (await this.request('session/new', { cwd: folder, mcpServers }, START_MS)) as {
      sessionId?: string;
    } | null;
    if (!opened?.sessionId) {
      throw new Error('The agent opened no session.');
    }
    this.sessionId = opened.sessionId;
  }

  get alive(): boolean {
    return this.ended === null;
  }

  /* whether the agent took Plicea's functions */
  async offers(): Promise<boolean> {
    await this.started;
    return this.offered;
  }

  /** Asks the agent a question in its session, and gives what it said while it worked on it. What it is told of
      Plicea (context) goes before the question where it is not what it was told last. */
  async ask(
    text: string,
    partial: Turn['partial'],
    timeoutMs = PROMPT_MS,
    context = '',
    stop?: AbortSignal,
  ): Promise<Answer> {
    await this.started;
    /* the person stopped the answer: the agent is told to cancel the turn, and ends it as cancelled */
    const cancel = (): void => {
      this.notify('session/cancel', { sessionId: this.sessionId });
    };
    const turn: Turn = { text: '', steps: [], partial };
    this.turn = turn;
    const told = context && context !== this.told ? [{ type: 'text', text: context }] : [];
    if (told.length) {
      this.told = context;
    }
    stop?.addEventListener('abort', cancel);
    try {
      const done = (await this.request(
        'session/prompt',
        { sessionId: this.sessionId, prompt: [...told, { type: 'text', text }] },
        timeoutMs,
        () => {
          this.notify('session/cancel', { sessionId: this.sessionId });
        },
      )) as { stopReason?: string } | null;
      const stopped =
        done?.stopReason && done.stopReason !== 'end_turn' ? `\n\n(The agent stopped: ${done.stopReason}.)` : '';
      return { text: turn.text.trim() + stopped, itemIds: [], steps: turn.steps };
    } finally {
      stop?.removeEventListener('abort', cancel);
      this.turn = null;
    }
  }

  stop(): void {
    if (this.ended === null) {
      this.child.kill();
    }
  }

  private request(method: string, params: unknown, timeoutMs: number, onTimeout?: () => void): Promise<unknown> {
    if (this.ended !== null) {
      return Promise.reject(new Error(this.ended));
    }
    const id = this.next++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        onTimeout?.();
        reject(new Error(`The agent did not answer within ${secondsOf(timeoutMs)}.`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: result => {
          clearTimeout(timer);
          resolve(result);
        },
        reject: error => {
          clearTimeout(timer);
          reject(error);
        },
      });
      this.send({ jsonrpc: '2.0', id, method, params });
    });
  }
  private notify(method: string, params: unknown): void {
    this.send({ jsonrpc: '2.0', method, params });
  }
  private send(message: unknown): void {
    if (this.ended === null) {
      this.child.stdin.write(JSON.stringify(message) + '\n');
    }
  }

  private read(chunk: string): void {
    this.buffer += chunk;
    for (let at = this.buffer.indexOf('\n'); at >= 0; at = this.buffer.indexOf('\n')) {
      const line = this.buffer.slice(0, at).trim();
      this.buffer = this.buffer.slice(at + 1);
      if (!line) {
        continue;
      }
      let message: { id?: number | string; method?: string; params?: unknown; result?: unknown; error?: unknown };
      try {
        message = JSON.parse(line) as typeof message;
      } catch {
        /* what is not a message of the protocol, as a line some agents log there */
        continue;
      }
      if (message.method) {
        this.called(message.method, message.params, message.id);
      } else if (message.id !== undefined) {
        this.answered(message);
      }
    }
  }
  private answered(message: { id?: number | string; result?: unknown; error?: unknown }): void {
    const waiting = this.pending.get(Number(message.id));
    if (!waiting) {
      return;
    }
    this.pending.delete(Number(message.id));
    if (message.error) {
      const error = message.error as { message?: string };
      waiting.reject(new Error(`The agent refused: ${error.message ?? JSON.stringify(message.error)}`));
    } else {
      waiting.resolve(message.result);
    }
  }
  /* what the agent asks or tells: what it does is noted, and what it asks of Plicea is refused, since Plicea offers it
     nothing yet */
  private called(method: string, params: unknown, id: number | string | undefined): void {
    if (method === 'session/update') {
      this.updated(params);
    }
    if (id === undefined) {
      return;
    }
    if (method === 'session/request_permission') {
      this.send({ jsonrpc: '2.0', id, result: { outcome: { outcome: 'cancelled' } } });
    } else {
      this.send({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Plicea offers no ${method} yet.` },
      });
    }
  }
  private updated(params: unknown): void {
    const turn = this.turn;
    const update = (params as { update?: Record<string, unknown> } | undefined)?.update;
    if (!turn || !update) {
      return;
    }
    const kind = update['sessionUpdate'];
    if (kind === 'agent_message_chunk') {
      turn.text += textIn(update['content']);
    } else if (kind === 'tool_call' && typeof update['title'] === 'string') {
      turn.steps.push(update['title']);
    } else {
      return;
    }
    turn.partial(turn.text, turn.steps);
  }

  private end(why: string): void {
    if (this.ended !== null) {
      return;
    }
    const wrote = this.errors.trim().split('\n').slice(-3).join(' ').trim();
    this.ended = wrote ? `${why} It said: ${wrote.length > SAID ? '…' + wrote.slice(-SAID) : wrote}` : why;
    for (const waiting of this.pending.values()) {
      waiting.reject(new Error(this.ended));
    }
    this.pending.clear();
  }
}

/* the text of a content block, or of a list of them */
const textIn = (content: unknown): string =>
  Array.isArray(content)
    ? content.map(textIn).join('')
    : content && typeof content === 'object' && (content as { type?: string }).type === 'text'
      ? asText((content as { text?: unknown }).text)
      : '';

/** The sessions of the coding agents, one for each conversation, while Plicea runs. */
export class AcpSessions {
  private readonly sessions = new Map<string, Session>();
  private readonly tokens = new Map<Session, string>();
  private mcp?: McpServer;

  constructor() {
    if (typeof process !== 'undefined') {
      process.once('exit', () => {
        this.stopAll();
      });
    }
  }

  /** Asks the agent of a conversation a question: in its session, or in a new one where there is none yet, the one
      there is ended, or the command it was started with is no longer the one that is set. */
  async ask(
    conversationId: string,
    settings: AcpSettings,
    folder: string,
    text: string,
    partial: (text: string, steps: readonly string[]) => void = () => {
      /* nothing to do */
    },
    tools?: AgentTools,
    stop?: AbortSignal,
  ): Promise<Answer> {
    const key = JSON.stringify([settings.command, argumentsOf(settings.arguments), folder]);
    let session = this.sessions.get(conversationId);
    if (!session || !session.alive || session.key !== key) {
      if (session) {
        this.stopOne(session);
      }
      let address: { token: string; url: string } | undefined;
      if (tools) {
        address = await (this.mcp ??= new McpServer()).open().catch(() => undefined);
      }
      session = Session.open(key, settings, folder, address);
      if (address) {
        this.tokens.set(session, address.token);
      }
      this.sessions.set(conversationId, session);
    }
    const steps = [`Asked ${settings.command} through ACP`];
    /* the functions answer for this question: its person, its project, and the items it changes */
    const changed = new Set<string>();
    const token = this.tokens.get(session);
    if (token && tools && this.mcp) {
      this.mcp.bind(token, {
        ...tools,
        run: async (name, args) => {
          const answer = await tools.run(name, args);
          for (const id of answer.changed ?? []) {
            changed.add(id);
          }
          return answer;
        },
      });
    }
    try {
      const offered = tools ? await session.offers() : false;
      if (tools && !offered) {
        steps.push(`${settings.command} takes no MCP server over HTTP, so it was offered none of Plicea's functions`);
      }
      const answer = await session.ask(
        text,
        (said, done) => {
          partial(said, [...steps, ...done]);
        },
        PROMPT_MS,
        offered ? present(tools, 'tools').context : '',
        stop,
      );
      return { ...answer, itemIds: [...changed], steps: [...steps, ...answer.steps] };
    } catch (error) {
      if (!session.alive) {
        this.sessions.delete(conversationId);
      }
      return { text: error instanceof Error ? error.message : String(error), itemIds: [], steps };
    }
  }
  forget(conversationId: string): void {
    const session = this.sessions.get(conversationId);
    if (session) {
      this.stopOne(session);
    }
    this.sessions.delete(conversationId);
  }
  stopAll(): void {
    for (const session of this.sessions.values()) {
      session.stop();
    }
    this.sessions.clear();
    this.tokens.clear();
    this.mcp?.stop();
  }
  private stopOne(session: Session): void {
    session.stop();
    const token = this.tokens.get(session);
    if (token) {
      this.mcp?.close(token);
    }
    this.tokens.delete(session);
  }
}

/* a time in whole seconds, in words */
const secondsOf = (ms: number): string => {
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  return `${seconds} second${seconds === 1 ? '' : 's'}`;
};
