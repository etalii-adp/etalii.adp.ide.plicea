/* Managed Agents sessions (etalii.adp spec 119, FR-010b, research R2): the agents of a Claude Platform organization
   as projects, and each agent's sessions as its threads, with the Claude API key of the tool's settings. The chosen
   session is followed by its stream of events, and the list of sessions is read again every half minute. A message is
   sent into a session as a user.message event; the model is the agent's own and cannot be chosen. */
import { isAborted } from '../../../../../../core/platform/aborted';
import { askJson, askStream, queryOf, type Ask } from './http';
import { readEvents } from './sse';
import {
  listOf,
  readOf,
  shownOf,
  textOf,
  type Message,
  type Messages,
  type Model,
  type Part,
  type Project,
  type Read,
  type Source,
  type Thread,
  type ThreadState,
} from '../../format/read';
import { nonEmpty } from '../../../../../../core/platform/present';

export const MANAGED_BETA = 'managed-agents-2026-04-01';
const PAGES = 50;
const WHAT = 'Managed Agents';
/* how often the sessions of an agent are read again while a viewer watches it */
export const SESSIONS_EVERY_MS = 30_000;

const stateOf = (status: unknown): ThreadState =>
  status === 'running' || status === 'rescheduling'
    ? 'running'
    : status === 'idle'
      ? 'idle'
      : status === 'terminated'
        ? 'ended'
        : 'unknown';

/* the text of an event's content blocks */
const textsOf = (content: unknown): Part[] =>
  listOf(content)
    .map(readOf)
    .filter(block => block.type === 'text' && typeof block.text === 'string' && block.text.trim())
    .map(block => ({ kind: 'text', text: block.text as string }));

/** A message of a session, from one of its events, as the viewer shows it; null where it shows nothing. */
export function managedMessageOf(event: Read): Message | null {
  const id = textOf(event.id) ?? '';
  const at = textOf(event.processed_at);
  const when = at ? { at } : {};
  switch (event.type) {
    case 'user.message': {
      const parts = textsOf(event.content);
      return parts.length ? { id, role: 'user', ...when, parts } : null;
    }
    case 'agent.message': {
      const parts = textsOf(event.content);
      return parts.length ? { id, role: 'assistant', ...when, parts } : null;
    }
    case 'agent.tool_use':
    case 'agent.mcp_tool_use':
    case 'agent.custom_tool_use':
      return {
        id,
        role: 'assistant',
        ...when,
        parts: [
          { kind: 'tool', name: textOf(event.name) ?? textOf(event.tool_name) ?? 'tool', input: shownOf(event.input) },
        ],
      };
    case 'agent.tool_result':
    case 'agent.mcp_tool_result':
    case 'user.custom_tool_result':
      return {
        id,
        role: 'tool',
        ...when,
        parts: [
          {
            kind: 'tool',
            name: 'result',
            input: '',
            result: shownOf(event.content),
            ...(event.is_error === true ? { failed: true } : {}),
          },
        ],
      };
    default:
      return null;
  }
}

/* The Claude projects of a managed workspace, as its API gives them. */
export class ManagedSource implements Source {
  readonly id = 'managed' as const;
  readonly sends = true;
  readonly #models = new Map<string, string>();

  readonly ask: Ask;
  readonly key: string;
  readonly showArchived: boolean;

  constructor(ask: Ask, key: string, showArchived: boolean) {
    this.ask = ask;
    this.key = key;
    this.showArchived = showArchived;
  }

  get #headers(): Record<string, string> {
    return { 'x-api-key': this.key, 'anthropic-version': '2023-06-01', 'anthropic-beta': MANAGED_BETA };
  }

  /* every entry of a list the page / next_page way, up to a bound */
  async #all(path: string, parameters: Record<string, string | undefined> = {}): Promise<Read[]> {
    const all: Read[] = [];
    let page: string | undefined;
    for (let read = 0; read < PAGES; read++) {
      const said = readOf(
        await askJson(this.ask, `${path}${queryOf({ ...parameters, page, limit: '100' })}`, this.#headers, WHAT),
      );
      all.push(...listOf(said.data).map(readOf));
      page = textOf(said.next_page);
      if (!page) {
        break;
      }
    }
    return all;
  }

  async projects(): Promise<Project[]> {
    const agents = await this.#all('/v1/agents', this.showArchived ? { include_archived: 'true' } : {});
    const projects: Project[] = [];
    for (const agent of agents) {
      const id = textOf(agent.id);
      if (!id || (agent.archived_at && !this.showArchived)) {
        continue;
      }
      const model = textOf(agent.model) ?? textOf(readOf(agent.model).id);
      if (model) {
        this.#models.set(id, model);
      }
      projects.push({
        id,
        name: textOf(agent.name) ?? id,
        ...(textOf(agent.updated_at) ? { updated: textOf(agent.updated_at) } : {}),
      });
    }
    return projects;
  }

  async threads(project: string): Promise<Thread[]> {
    const sessions = await this.#all('/v1/sessions', {
      agent_id: project,
      ...(this.showArchived ? { include_archived: 'true' } : {}),
    });
    const threads: Thread[] = [];
    for (const session of sessions) {
      const id = textOf(session.id);
      const agent = readOf(session.agent);
      if (!id || (textOf(agent.id) && textOf(agent.id) !== project)) {
        continue;
      }
      if (session.archived_at && !this.showArchived) {
        continue;
      }
      threads.push({
        id,
        title: nonEmpty(textOf(session.title)) ?? id,
        state: stateOf(session.status),
        ...(textOf(session.updated_at) ? { updated: textOf(session.updated_at) } : {}),
        ...(this.#models.get(project) ? { model: this.#models.get(project) } : {}),
      });
    }
    return threads.sort((one, other) => (other.updated ?? '').localeCompare(one.updated ?? ''));
  }

  #session(thread: string): string {
    if (!/^[A-Za-z0-9_-]+$/.test(thread)) {
      throw new Error(`${thread} is no Managed Agents session.`);
    }
    return `/v1/sessions/${thread}`;
  }

  async messages(_project: string, thread: string, after?: string): Promise<Messages> {
    const events = await this.#all(`${this.#session(thread)}/events`);
    let start = 0;
    if (after) {
      const seen = events.findIndex(event => event.id === after);
      start = seen < 0 ? 0 : seen + 1;
    }
    const fresh = events.slice(start);
    const items = fresh.map(managedMessageOf).filter((one): one is Message => one !== null);
    return { items, cursor: textOf(events.at(-1)?.id) ?? after ?? '' };
  }

  watch(project: string, chosen: string | undefined, changed: (topic: string) => void): () => void {
    const timer = setInterval(() => {
      changed('threads');
    }, SESSIONS_EVERY_MS);
    const gone = new AbortController();
    if (chosen) {
      void this.#follow(chosen, changed, gone.signal);
    }
    void project;
    return () => {
      clearInterval(timer);
      gone.abort();
    };
  }

  /* follows a session's stream, and opens it again when the server ends a quiet one, until it is let go */
  async #follow(thread: string, changed: (topic: string) => void, signal: AbortSignal): Promise<void> {
    while (!signal.aborted) {
      try {
        const answer = await askStream(this.ask, `${this.#session(thread)}/events/stream`, this.#headers, signal);
        if (!answer.ok || !answer.body) {
          return;
        }
        await readEvents(answer.body, data => {
          const type = textOf(readOf(data).type) ?? '';
          if (type.startsWith('session.status')) {
            changed('threads');
          }
          changed(`messages:${thread}`);
        });
      } catch {
        if (isAborted(signal)) {
          return;
        }
      }
      await new Promise(done => setTimeout(done, 2_000));
    }
  }

  async models(project: string): Promise<Model[]> {
    if (!this.#models.has(project)) {
      await this.projects();
    }
    const model = this.#models.get(project);
    return model ? [{ id: model, label: model }] : [];
  }

  async send(_project: string, thread: string, text: string): Promise<void> {
    await askJson(this.ask, `${this.#session(thread)}/events`, this.#headers, WHAT, {
      method: 'POST',
      body: { events: [{ type: 'user.message', content: [{ type: 'text', text }] }] },
    });
  }
}
