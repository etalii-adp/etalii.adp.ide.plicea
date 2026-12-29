/* What the Claude project viewer's page asks its service (etalii.adp spec 119, contracts/sources.md): the projects of
   the chosen source, a project's threads, a thread's messages, the models and the plan usage, sending a message, and
   watching a project while a viewer shows it. What was read is kept in the program's data folder, never in the
   project (FR-019 to FR-021), so that a viewer that opens shows it at once and asks only for what is new. */
import { perhaps, nonEmpty } from '../../../../../../core/platform/present';
import type { AgentParameters } from '../../../../../../core/platform/service/agent';
import type { ToolCall, ToolCalls } from '../../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { sourceFor } from './source';
import {
  keptName,
  type Model,
  type NoUsage,
  type Usage,
  type KeptProject,
  type Message,
  type Project,
  type SourceId,
  type Thread,
} from '../../format/read';
import { chosenOf } from '../../document';
import { messageText, threadsText } from '../agent/agent';
import { usageFor } from './usage';
import { usageSaid } from './said';
import { ignored } from '../../../../../../core/log';

/* the most messages kept of one thread */
const KEPT_MESSAGES = 10_000;
/* the longest a message sent may be */
const SEND_MAX = 100_000;

/** What is kept of a project, or an empty record where nothing is, or what is kept cannot be read (it is made again). */
export async function keptOf(host: ToolServiceHost, source: SourceId, project: string): Promise<KeptProject> {
  const text = await host.kept(keptName(source, project));
  if (text) {
    try {
      const kept = JSON.parse(text) as KeptProject;
      if (
        perhaps<unknown>(kept.version) === 1 &&
        Array.isArray(kept.threads) &&
        !!perhaps(kept.messages) &&
        typeof kept.messages === 'object'
      ) {
        return kept;
      }
    } catch (error) {
      /* made again below */ ignored('ai-anthropic-project/calls')(error);
    }
  }
  return { version: 1, read: '', threads: [], messages: {} };
}
const keep = (host: ToolServiceHost, source: SourceId, project: string, kept: KeptProject): Promise<void> =>
  host.keep(keptName(source, project), JSON.stringify(kept));

/* a call's arguments, as an agent function's parameters say them */
const args = (properties: AgentParameters['properties'], required: readonly string[] = []): AgentParameters => ({
  type: 'object',
  properties,
  required,
});
const PROJECT = {
  type: 'string',
  description: 'The id of the Claude project, as its source names it.',
  minLength: 1,
  maxLength: 400,
} as const;
const THREAD = {
  type: 'string',
  description: 'The id of a thread of the project.',
  minLength: 1,
  maxLength: 200,
} as const;

/* the same where it may be left out, as the agent does: the project the item shows */
const OWN_PROJECT = {
  ...PROJECT,
  description: 'The id of the Claude project, as its source names it; the one the item shows where it is left out.',
} as const;
async function projectOf(project: string | undefined, host: ToolServiceHost): Promise<string> {
  const id = nonEmpty(project) ?? chosenOf((await host.document?.()) ?? '')?.id;
  if (!id) {
    throw new Error('The item shows no Claude project: choose one first.');
  }
  return id;
}
/* the most of a conversation the agent is told, from its end */
const TOLD_MESSAGES = 20;
const TOLD_THREADS = 50;

/* what a call answers beside what it read: the warning of the source chosen, where there is one */
interface Answered {
  readonly source: SourceId;
  readonly warning?: string;
}

/* The watches that run, by the account, the item and the project they are for. A page renews its watch while it shows
   the project; one that is not renewed in time is let go, as when the page is closed or its connection is lost. */
interface Watching {
  readonly chosen: string | undefined;
  readonly stop: () => void;
  until: number;
}
export const WATCH_LEASE_MS = 90_000;
const watching = new Map<string, Watching>();
let sweeping: ReturnType<typeof setInterval> | undefined;
function sweep(): void {
  const now = Date.now();
  for (const [key, watch] of watching) {
    if (watch.until < now) {
      watch.stop();
      watching.delete(key);
    }
  }
  if (!watching.size && sweeping) {
    clearInterval(sweeping);
    sweeping = undefined;
  }
}
/** Lets go of every watch, as a test ends. */
export function stopWatching(): void {
  for (const watch of watching.values()) {
    watch.stop();
  }
  watching.clear();
  if (sweeping) {
    clearInterval(sweeping);
  }
  sweeping = undefined;
}

const projects: ToolCall<Record<string, never>, Answered & { projects: Project[] }> = {
  title: 'Read the Claude projects',
  arguments: args({}),
  async run(_args, host) {
    const { source, warning } = await sourceFor(host);
    return { source: source.id, ...(warning ? { warning } : {}), projects: await source.projects() };
  },
};

const kept: ToolCall<{ project: string }, Answered & { kept: KeptProject; sends: boolean }> = {
  title: 'Show what was read of the Claude project before',
  arguments: args({ project: PROJECT }, ['project']),
  async run({ project }, host) {
    const { source, warning } = await sourceFor(host);
    return {
      source: source.id,
      ...(warning ? { warning } : {}),
      sends: source.sends,
      kept: await keptOf(host, source.id, project),
    };
  },
};

const threads: ToolCall<{ project?: string }, Answered & { threads: Thread[] }> = {
  title: 'Read the threads of the Claude project',
  arguments: args({ project: OWN_PROJECT }),
  async run({ project: named }, host) {
    const project = await projectOf(named, host);
    const { source, warning } = await sourceFor(host);
    const read = await source.threads(project);
    const before = await keptOf(host, source.id, project);
    await keep(host, source.id, project, { ...before, read: new Date().toISOString(), threads: read });
    return { source: source.id, ...(warning ? { warning } : {}), threads: read };
  },
  agent: {
    openWorld: true,
    description: `Reads the threads of the Claude project anew from where they are kept, and lists the ${TOLD_THREADS} that changed last. claude_project_list_threads lists what was read before.`,
    meta: { title: 'Read the threads of the Claude project anew', effect: { does: 'reads' } },
    said: ({ threads: read, warning }) => [warning, threadsText(read, TOLD_THREADS)].filter(Boolean).join('\n'),
  },
};

const messages: ToolCall<
  { project?: string; thread: string; after?: string },
  Answered & { items: Message[]; cursor: string; fresh: boolean }
> = {
  title: 'Read a thread of the Claude project',
  arguments: args(
    {
      project: OWN_PROJECT,
      thread: THREAD,
      after: {
        type: 'string',
        description: 'Where the page read to before; all of it where it is left out.',
        maxLength: 400,
      },
    },
    ['thread'],
  ),
  async run({ project: named, thread, after }, host) {
    const project = await projectOf(named, host);
    const { source, warning } = await sourceFor(host);
    const before = await keptOf(host, source.id, project);
    const known = before.messages[thread];
    /* reads on from where it was kept, unless the page read from somewhere else */
    const from = after ?? known?.read;
    const read = await source.messages(project, thread, nonEmpty(from) ?? undefined);
    const base = from && from === known?.read ? known.items : [];
    const ids = new Set(base.map(one => one.id));
    const items = [...base, ...read.items.filter(one => !ids.has(one.id))].slice(-KEPT_MESSAGES);
    await keep(host, source.id, project, {
      ...before,
      messages: { ...before.messages, [thread]: { read: read.cursor, items } },
    });
    return {
      source: source.id,
      ...(warning ? { warning } : {}),
      items: after ? [...read.items] : items,
      cursor: read.cursor,
      fresh: !!after,
    };
  },
  agent: {
    openWorld: true,
    description: `Reads a thread of the Claude project anew from where it is kept, as after a message was sent into it, and tells its last ${TOLD_MESSAGES} messages, with each tool call folded to one line. claude_project_read_thread tells more of what was read before.`,
    meta: {
      title: 'Read a thread of the Claude project anew',
      effect: { does: 'reads' },
      examples: [{ thread: '0b1c2d3e-aaaa-bbbb-cccc-1234567890ab' }],
    },
    said: ({ items }) => items.slice(-TOLD_MESSAGES).map(messageText).join('\n\n') || 'The thread has no messages yet.',
  },
};

const models: ToolCall<{ project?: string; thread?: string }, { models: Model[]; sends: boolean }> = {
  title: 'Read the models a message is sent with',
  arguments: args({ project: OWN_PROJECT, thread: THREAD }),
  async run({ project, thread }, host) {
    const { source } = await sourceFor(host);
    return { models: await source.models(await projectOf(project, host), thread), sends: source.sends };
  },
  agent: {
    openWorld: true,
    description: 'Lists the models a message can be sent with into a thread of the Claude project, by their ids.',
    meta: { title: 'List the models of the Claude project', effect: { does: 'reads' } },
    said: ({ models: list, sends }) =>
      sends
        ? list.map(one => `- ${one.label} (id ${one.id})`).join('\n') || 'It names no model.'
        : 'The source is read only: no message can be sent into its threads.',
  },
};

const send: ToolCall<{ project?: string; thread: string; text: string; model?: string }, { sent: true }> = {
  title: 'Send a message into the thread',
  arguments: args(
    {
      project: OWN_PROJECT,
      thread: THREAD,
      text: { type: 'string', description: 'What to send.', minLength: 1, maxLength: SEND_MAX },
      model: { type: 'string', description: 'The model to answer with, by its id.', maxLength: 200 },
    },
    ['thread', 'text'],
  ),
  async run({ project: named, thread, text, model }, host) {
    const { source } = await sourceFor(host);
    if (!source.send || !source.sends) {
      throw new Error('The Compliance API only reads: a message cannot be sent into this thread.');
    }
    if (!text.trim()) {
      throw new Error('There is nothing to send.');
    }
    const project = await projectOf(named, host);
    await source.send(project, thread, text, nonEmpty(model));
    host.push('changed', { project, what: `messages:${thread}` });
    host.push('changed', { project, what: 'threads' });
    return { sent: true };
  },
  agent: {
    openWorld: true,
    description:
      'Sends a message into a thread of the Claude project, where Claude reads it and goes on with its work: it can change files and use up the plan of the person. A local Claude Code session answers before this returns, which can take minutes; claude_project_messages reads the answer.',
    meta: {
      title: 'Send a message into a thread of the Claude project',
      effect: { does: 'changes', repeatable: false },
      when: 'Use it only where the person asks for a message to be sent, with what they want to say.',
      examples: [{ thread: '0b1c2d3e-aaaa-bbbb-cccc-1234567890ab', text: 'Add a test for the new report too.' }],
    },
    said: (_, { thread }) =>
      `The message was sent. claude_project_messages with thread ${thread} reads what is answered.`,
  },
};

const usage: ToolCall<Record<string, never>, Usage | NoUsage> = {
  title: 'Read the plan usage',
  arguments: args({}),
  run: (_args, host) => usageFor(host),
  agent: {
    openWorld: true,
    description:
      "Tells how much of the 5-hour and weekly limits of the person's Claude plan is used, and when each starts again.",
    meta: { title: 'Read the plan usage', effect: { does: 'reads' } },
    said: usageSaid,
  },
};

const forget: ToolCall<{ project: string }, { forgotten: true }> = {
  title: 'Forget what was kept of the Claude project',
  arguments: args({ project: PROJECT }, ['project']),
  async run({ project }, host) {
    const { source } = await sourceFor(host);
    await host.forget(keptName(source.id, project));
    return { forgotten: true };
  },
};

const watch: ToolCall<{ project: string; chosen?: string }, { until: number }> = {
  title: 'Follow the Claude project while it is shown',
  arguments: args({ project: PROJECT, chosen: THREAD }, ['project']),
  async run({ project, chosen }, host) {
    const { source } = await sourceFor(host);
    const key = `${host.account}\u0000${host.item}\u0000${source.id}\u0000${project}`;
    const now = Date.now();
    const known = watching.get(key);
    if (known && known.chosen === chosen) {
      known.until = now + WATCH_LEASE_MS;
      return { until: known.until };
    }
    known?.stop();
    const stop = source.watch(project, chosen, what => {
      host.push('changed', { project, what });
    });
    watching.set(key, { chosen, stop, until: now + WATCH_LEASE_MS });
    sweeping ??= setInterval(sweep, WATCH_LEASE_MS / 3);
    (sweeping as { unref?: () => void }).unref?.();
    return { until: now + WATCH_LEASE_MS };
  },
};

const unwatch: ToolCall<{ project: string }, { stopped: boolean }> = {
  title: 'Stop following the Claude project',
  arguments: args({ project: PROJECT }, ['project']),
  async run({ project }, host) {
    const { source } = await sourceFor(host);
    const key = `${host.account}\u0000${host.item}\u0000${source.id}\u0000${project}`;
    const known = watching.get(key);
    known?.stop();
    watching.delete(key);
    return { stopped: !!known };
  },
};

export const calls: ToolCalls = { projects, kept, threads, messages, models, send, usage, forget, watch, unwatch };
