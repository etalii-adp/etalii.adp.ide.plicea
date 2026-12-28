/* What the Claude Project Viewer reads of a source, on both sides, whichever answers (etalii.adp spec 119, contracts/sources.md,
   data-model.md): its projects, a project's threads and a thread's messages, the models a message is sent with, and a
   watch that tells when something changed. Nothing outside service/sources/ knows which source answers. */

export type SourceId = 'local' | 'compliance' | 'managed';
export const SOURCE_IDS: readonly SourceId[] = ['local', 'compliance', 'managed'];

export interface Project {
  readonly id: string;
  readonly name: string;
  /* where the project opens in Claude, where the source has such a place */
  readonly href?: string | undefined;
  /* when it last changed, as an ISO 8601 time */
  readonly updated?: string | undefined;
}

export type ThreadState = 'running' | 'idle' | 'ended' | 'unknown';

export interface Thread {
  readonly id: string;
  readonly title: string;
  readonly state: ThreadState;
  readonly updated?: string | undefined;
  readonly href?: string | undefined;
  readonly model?: string | undefined;
}

/* a part of a message: text in Markdown, or a tool's call with what it was given and what it answered */
export type Part =
  | { readonly kind: 'text'; readonly text: string }
  | {
      readonly kind: 'tool';
      readonly name: string;
      readonly input: string;
      readonly result?: string;
      readonly failed?: boolean;
    };

export interface Message {
  readonly id: string;
  readonly role: 'user' | 'assistant' | 'tool';
  /* who wrote it, where that is more than its role: the person a project's message came from, the coordinator */
  readonly from?: string | undefined;
  readonly at?: string | undefined;
  readonly parts: readonly Part[];
  readonly model?: string | undefined;
}

/* the messages of a thread from a point on, and where to read on from */
export interface Messages {
  readonly items: readonly Message[];
  readonly cursor: string;
}

export interface Model {
  readonly id: string;
  readonly label: string;
}

/* the plan usage and limits (FR-030) */
/* one window of the plan: how much of it is used (0 to 1), and when it starts again */
export interface Window {
  readonly used: number;
  readonly resets?: string;
}
export interface Usage {
  readonly fiveHour?: Window;
  readonly week?: Window;
  /* when it was read */
  readonly read: string;
}
/* what the page is told where usage cannot be read */
export interface NoUsage {
  readonly unread: string;
}

/* what is kept of a project, as data-model.md says it */
export interface KeptProject {
  readonly version: 1;
  readonly read: string;
  readonly threads: readonly Thread[];
  readonly messages: Readonly<Record<string, { readonly read: string; readonly items: readonly Message[] }>>;
}
/** The name a project's kept data has, under the tool's own folder of the program's data folder. */
export const keptName = (source: SourceId, project: string): string =>
  `${source}/${project.replace(/[^A-Za-z0-9._-]/g, '_').replace(/^\.+/, '_')}.json`;

export interface Source {
  readonly id: SourceId;
  /* whether a message can be sent into a thread of it (FR-028) */
  readonly sends: boolean;
  projects: () => Promise<Project[]>;
  threads: (project: string) => Promise<Thread[]>;
  messages: (project: string, thread: string, after?: string) => Promise<Messages>;
  /* tells, by a topic ("threads" or "messages:<thread>"), what changed, until it is let go */
  watch: (project: string, chosen: string | undefined, changed: (topic: string) => void) => () => void;
  models: (project: string, thread?: string) => Promise<Model[]>;
  send?: (project: string, thread: string, text: string, model?: string) => Promise<void>;
}

/* the text of a tool's input or result as the page shows it, folded: JSON as JSON, text as it is */
export function shownOf(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (value === undefined || value === null) {
    return '';
  }
  if (Array.isArray(value)) {
    return value
      .map(entry =>
        entry && typeof entry === 'object' && typeof (entry as { text?: unknown }).text === 'string'
          ? (entry as { text: string }).text
          : shownOf(entry),
      )
      .join('\n');
  }
  return JSON.stringify(value, null, 2);
}

/* a thing read from a source, as an object whose members are looked at one by one */
export type Read = Record<string, unknown>;
export const readOf = (value: unknown): Read =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Read) : {};
export const textOf = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);
export const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
