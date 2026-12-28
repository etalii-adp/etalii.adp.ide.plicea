/* The conversations with an agent that runs as a program of its own. */
import { type AcpSettings, PROMPT_MS, Session, argumentsOf } from './acp';
import { McpServer } from './mcp';
import type { AgentTools } from './tools';
import type { Answer } from './conversations';
import { present } from '../../../platform/present';
import { ignored } from '../../../log';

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
        address = await (this.mcp ??= new McpServer()).open().catch(ignored('workspace/acp-sessions'));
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
