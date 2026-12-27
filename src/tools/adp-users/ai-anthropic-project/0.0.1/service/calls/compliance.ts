/* The Claude Compliance API (etalii.adp spec 119, FR-010a, research R1): the projects of a Claude Enterprise
   organization, and the chats in them, read-only, with an access key the organization's owner made. It is read again
   every few minutes, as nothing tells when it changed. Chats of a project are listed with its creator, as the API
   lists a project's chats only together with the people whose chats they are. */
import { askJson, queryOf, type Ask } from './http';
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
} from '../../format/read';
import { nonEmpty } from '../../../../../../core/platform/present';

/* the version of the API the viewer was written against */
export const COMPLIANCE_VERSION = '2026-10-21';
/* the most pages a list is read for, so that a list that never ends cannot hold a call */
const PAGES = 50;
const WHAT = 'The Compliance API';

/* a project as the viewer keeps it beside what it shows: who made it, whose chats it lists */
interface Known {
  readonly project: Project;
  readonly creator?: string;
}

/* the parts of a chat message, as the API says them */
function partsOf(content: unknown): Part[] {
  const parts: Part[] = [];
  for (const entry of listOf(content)) {
    const block = readOf(entry);
    if (block.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
      parts.push({ kind: 'text', text: block.text });
    } else if (block.type === 'tool_use') {
      parts.push({ kind: 'tool', name: textOf(block.name) ?? 'tool', input: shownOf(block.input) });
    } else if (block.type === 'tool_result') {
      parts.push({
        kind: 'tool',
        name: 'result',
        input: '',
        result: shownOf(block.content),
        ...(block.is_error === true ? { failed: true } : {}),
      });
    }
  }
  return parts;
}

/** A message of a chat, as the viewer shows it; null where it shows nothing. */
export function complianceMessageOf(said: Read): Message | null {
  const parts = partsOf(said.content);
  if (!parts.length) {
    return null;
  }
  const tools = parts.every(part => part.kind === 'tool' && part.name === 'result');
  return {
    id: textOf(said.id) ?? '',
    role: said.role === 'assistant' ? 'assistant' : tools ? 'tool' : 'user',
    ...(textOf(said.created_at) ? { at: textOf(said.created_at) } : {}),
    parts,
  };
}

/* The Claude projects and conversations of an organization, as its compliance API gives them. */
export class ComplianceSource implements Source {
  readonly id = 'compliance' as const;
  readonly sends = false;
  readonly #known = new Map<string, Known>();

  readonly ask: Ask;
  readonly key: string;
  readonly organization: string | undefined;
  readonly checkEveryMs: number;

  constructor(ask: Ask, key: string, organization: string | undefined, checkEveryMs: number) {
    this.ask = ask;
    this.key = key;
    this.organization = organization;
    this.checkEveryMs = checkEveryMs;
  }

  get #headers(): Record<string, string> {
    return { authorization: `Bearer ${this.key}`, 'anthropic-version': COMPLIANCE_VERSION };
  }

  async projects(): Promise<Project[]> {
    const projects: Project[] = [];
    let page: string | undefined;
    for (let read = 0; read < PAGES; read++) {
      const said = readOf(
        await askJson(
          this.ask,
          `/v1/compliance/apps/projects${queryOf({ organization_ids: this.organization ? [this.organization] : undefined, page })}`,
          this.#headers,
          WHAT,
        ),
      );
      for (const entry of listOf(said.data)) {
        const one = readOf(entry);
        const id = textOf(one.id);
        if (!id || one.deleted_at) {
          continue;
        }
        const project: Project = {
          id,
          name: textOf(one.name) ?? id,
          ...(textOf(one.href) ? { href: textOf(one.href) } : {}),
          ...(textOf(one.updated_at) ? { updated: textOf(one.updated_at) } : {}),
        };
        const creator = textOf(readOf(one.user).id);
        this.#known.set(id, { project, ...(creator ? { creator } : {}) });
        projects.push(project);
      }
      page = textOf(said.next_page);
      if (!page) {
        break;
      }
    }
    return projects;
  }

  async #creator(project: string): Promise<string | undefined> {
    if (!this.#known.has(project)) {
      await this.projects();
    }
    const known = this.#known.get(project);
    if (!known) {
      throw new Error(`${WHAT} knows no project ${project}.`);
    }
    return known.creator;
  }

  async threads(project: string): Promise<Thread[]> {
    const creator = await this.#creator(project);
    const threads: Thread[] = [];
    let after: string | undefined;
    for (let read = 0; read < PAGES; read++) {
      const said = readOf(
        await askJson(
          this.ask,
          `/v1/compliance/apps/chats${queryOf({ project_ids: [project], user_ids: creator ? [creator] : undefined, after_id: after, limit: 100 })}`,
          this.#headers,
          WHAT,
        ),
      );
      for (const entry of listOf(said.data)) {
        const one = readOf(entry);
        const id = textOf(one.id);
        if (!id || one.deleted_at) {
          continue;
        }
        threads.push({
          id,
          title: nonEmpty(textOf(one.name)) ?? 'Untitled chat',
          state: 'ended',
          ...(textOf(one.updated_at) ? { updated: textOf(one.updated_at) } : {}),
          ...(textOf(one.href) ? { href: textOf(one.href) } : {}),
          ...(textOf(one.model) ? { model: textOf(one.model) } : {}),
        });
      }
      after = said.has_more === true ? textOf(said.last_id) : undefined;
      if (!after) {
        break;
      }
    }
    return threads.sort((one, other) => (other.updated ?? '').localeCompare(one.updated ?? ''));
  }

  async messages(_project: string, thread: string, after?: string): Promise<Messages> {
    if (!/^[A-Za-z0-9_-]+$/.test(thread)) {
      throw new Error(`${thread} is no chat of the Compliance API.`);
    }
    const items: Message[] = [];
    let from = nonEmpty(after);
    let cursor = after ?? '';
    for (let read = 0; read < PAGES; read++) {
      const said = readOf(
        await askJson(
          this.ask,
          `/v1/compliance/apps/chats/${thread}/messages${queryOf({ after_id: from, order: 'asc', limit: 100 })}`,
          this.#headers,
          WHAT,
        ),
      );
      for (const entry of listOf(said.chat_messages ?? said.data)) {
        const one = readOf(entry);
        cursor = textOf(one.id) ?? cursor;
        const message = complianceMessageOf(one);
        if (message) {
          items.push(message);
        }
      }
      from = said.has_more === true ? textOf(said.last_id) : undefined;
      if (!from) {
        break;
      }
    }
    return { items, cursor };
  }

  watch(_project: string, chosen: string | undefined, changed: (topic: string) => void): () => void {
    const timer = setInterval(() => {
      changed('threads');
      if (chosen) {
        changed(`messages:${chosen}`);
      }
    }, this.checkEveryMs);
    return () => {
      clearInterval(timer);
    };
  }

  models(): Promise<Model[]> {
    return Promise.resolve([]);
  }
}
