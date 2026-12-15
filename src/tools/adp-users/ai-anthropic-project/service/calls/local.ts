/* Local Claude Code projects (etalii.adp spec 119, FR-010c, research R4): the sessions Claude Code keeps on a person's
   own computer, one folder of projects/ for each folder it worked in, one .jsonl file for each session, one JSON line
   for each step. A project is such a folder, named by the folder its sessions worked in (their cwd); a thread is one
   of its sessions; a message is a line of the user or the assistant. A message is sent by resuming the session with
   the claude command, in the folder it worked in. Read through ide-io only, offered only on a person's own computer. */
import type { ToolCallIo } from '../../../../_service/tool-service';
import {
  listOf,
  readOf,
  textOf,
  type Read,
  type Message,
  type Messages,
  type Model,
  type Part,
  type Project,
  type Source,
  type Thread,
} from '../../format/read';

/* a session whose file changed this recently is taken to be at work */
export const RUNNING_MS = 60_000;
/* the models a message is sent with, as Claude Code names them; the session's own is added */
const MODELS: readonly Model[] = [
  { id: 'default', label: 'Default' },
  { id: 'opus', label: 'Opus' },
  { id: 'sonnet', label: 'Sonnet' },
  { id: 'haiku', label: 'Haiku' },
];
/* how long a resumed session may take to answer */
const SEND_MS = 15 * 60_000;

/* the parts of a line's message, as Claude Code writes its content: a text, or blocks of text, of a tool's call and of
   its result; thinking is not shown */
function partsOf(content: unknown): Part[] {
  if (typeof content === 'string') return content.trim() ? [{ kind: 'text', text: content }] : [];
  const parts: Part[] = [];
  for (const entry of listOf(content)) {
    const block = readOf(entry);
    if (block.type === 'text' && typeof block.text === 'string' && block.text.trim())
      parts.push({ kind: 'text', text: block.text });
    else if (block.type === 'tool_use')
      parts.push({
        kind: 'tool',
        name: textOf(block.name) ?? 'tool',
        input: JSON.stringify(block.input ?? {}, null, 2),
      });
    else if (block.type === 'tool_result')
      parts.push({
        kind: 'tool',
        name: 'result',
        input: '',
        result: resultOf(block.content),
        ...(block.is_error === true ? { failed: true } : {}),
      });
  }
  return parts;
}
const resultOf = (content: unknown): string =>
  typeof content === 'string'
    ? content
    : listOf(content)
        .map(entry => textOf(readOf(entry).text) ?? '')
        .join('\n');

/** The message one line of a session's file holds, or null where it holds none that is shown. */
export function messageOf(line: Read): Message | null {
  if ((line.type !== 'user' && line.type !== 'assistant') || line.isSidechain === true) return null;
  const message = readOf(line.message);
  const parts = partsOf(message.content);
  if (!parts.length) return null;
  const results = parts.every(part => part.kind === 'tool' && part.name === 'result');
  const model = textOf(message.model);
  return {
    id: textOf(line.uuid) ?? `${textOf(line.timestamp) ?? ''}-${line.type}`,
    role: line.type === 'assistant' ? 'assistant' : results ? 'tool' : 'user',
    ...(textOf(line.timestamp) ? { at: textOf(line.timestamp) } : {}),
    parts,
    ...(model && model !== '<synthetic>' ? { model } : {}),
  };
}

/** The lines of a file's text that are whole, as JSON, and how many bytes they took. */
export function linesOf(text: string): { lines: Read[]; used: number } {
  const end = text.lastIndexOf('\n');
  if (end < 0) return { lines: [], used: 0 };
  const lines: Read[] = [];
  for (const line of text.slice(0, end).split('\n')) {
    if (!line.trim()) continue;
    try {
      lines.push(readOf(JSON.parse(line)));
    } catch {
      /* a line that is no JSON is not shown */
    }
  }
  return { lines, used: new TextEncoder().encode(text.slice(0, end + 1)).length };
}

/* what a session's file says of itself: the folder it worked in, its title and its model, as last read */
interface Told {
  readonly size: number;
  readonly changed: number;
  readonly cwd?: string;
  readonly title: string;
  readonly model?: string;
}

const PROJECTS = 'projects';
const decoder = new TextDecoder();

export class LocalSource implements Source {
  readonly id = 'local' as const;
  readonly sends = true;
  /* what each session's file said, by its path, while its size and time stay as they were */
  readonly #told = new Map<string, Told>();

  constructor(
    readonly io: ToolCallIo,
    readonly folder: string,
    readonly command: string,
  ) {}

  #projectFolder(project: string): string {
    if (!/^[^/\\]+$/.test(project) || /^\.+$/.test(project)) throw new Error(`${project} is no local project.`);
    return `${this.folder}/${PROJECTS}/${project}`;
  }
  #file(project: string, thread: string): string {
    if (!/^[A-Za-z0-9-]+$/.test(thread)) throw new Error(`${thread} is no Claude Code session.`);
    return `${this.#projectFolder(project)}/${thread}.jsonl`;
  }

  async #sessions(project: string): Promise<{ name: string; size: number; changed: number }[]> {
    try {
      return (await this.io.files.list(this.#projectFolder(project))).filter(
        entry => !entry.folder && entry.name.endsWith('.jsonl'),
      );
    } catch {
      throw new Error(`Claude Code keeps no project ${project} in ${this.folder}.`);
    }
  }

  /* what a session's file says of itself, read again only once it changed */
  async #tell(path: string, size: number, changed: number): Promise<Told> {
    const known = this.#told.get(path);
    if (known && known.size === size && known.changed === changed) return known;
    const { lines } = linesOf(decoder.decode(await this.io.files.read(path)));
    let cwd: string | undefined;
    let summary: string | undefined;
    let first: string | undefined;
    let model: string | undefined;
    for (const line of lines) {
      cwd ??= textOf(line.cwd);
      if (line.type === 'summary') summary = textOf(line.summary) ?? summary;
      const message = messageOf(line);
      if (!message) continue;
      if (message.role === 'user' && !first) first = message.parts.find(part => part.kind === 'text')?.text;
      model = message.model ?? model;
    }
    const title = (summary ?? first ?? '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Untitled session';
    const told: Told = { size, changed, ...(cwd ? { cwd } : {}), title, ...(model ? { model } : {}) };
    this.#told.set(path, told);
    return told;
  }

  async projects(): Promise<Project[]> {
    let listed;
    try {
      listed = await this.io.files.list(`${this.folder}/${PROJECTS}`);
    } catch {
      throw new Error(
        `Claude Code keeps no projects in ${this.folder}: set the Claude Code folder in the tool's settings.`,
      );
    }
    const projects: Project[] = [];
    for (const entry of listed.filter(one => one.folder)) {
      const sessions = await this.#sessions(entry.name).catch(() => []);
      if (!sessions.length) continue;
      /* the smallest session is read to learn the folder they worked in */
      const smallest = sessions.reduce((one, other) => (other.size < one.size ? other : one));
      const told = await this.#tell(
        `${this.#projectFolder(entry.name)}/${smallest.name}`,
        smallest.size,
        smallest.changed,
      ).catch(() => undefined);
      const changed = Math.max(...sessions.map(one => one.changed));
      projects.push({ id: entry.name, name: told?.cwd ?? entry.name, updated: new Date(changed).toISOString() });
    }
    return projects.sort((one, other) => (other.updated ?? '').localeCompare(one.updated ?? ''));
  }

  async threads(project: string): Promise<Thread[]> {
    const now = Date.now();
    const threads: Thread[] = [];
    for (const session of await this.#sessions(project)) {
      const told = await this.#tell(`${this.#projectFolder(project)}/${session.name}`, session.size, session.changed);
      threads.push({
        id: session.name.slice(0, -'.jsonl'.length),
        title: told.title,
        state: now - session.changed < RUNNING_MS ? 'running' : 'idle',
        updated: new Date(session.changed).toISOString(),
        ...(told.model ? { model: told.model } : {}),
      });
    }
    return threads.sort((one, other) => (other.updated ?? '').localeCompare(one.updated ?? ''));
  }

  async messages(project: string, thread: string, after?: string): Promise<Messages> {
    const at = after && /^\d+$/.test(after) ? Number(after) : 0;
    const file = this.#file(project, thread);
    let bytes: Uint8Array;
    try {
      bytes = await this.io.files.readFrom(file, at);
    } catch {
      throw new Error(`Claude Code keeps no session ${thread} in ${project}.`);
    }
    const { lines, used } = linesOf(decoder.decode(bytes));
    const items = lines.map(messageOf).filter((one): one is Message => one !== null);
    return { items, cursor: String(at + used) };
  }

  watch(project: string, _chosen: string | undefined, changed: (topic: string) => void): () => void {
    return this.io.files.watch(this.#projectFolder(project), names => {
      changed('threads');
      for (const name of names) if (name.endsWith('.jsonl')) changed(`messages:${name.slice(0, -'.jsonl'.length)}`);
    });
  }

  async models(project: string, thread?: string): Promise<Model[]> {
    const own = thread ? (await this.threads(project)).find(one => one.id === thread)?.model : undefined;
    return own && !MODELS.some(model => model.id === own) ? [...MODELS, { id: own, label: own }] : [...MODELS];
  }

  async send(project: string, thread: string, text: string, model?: string): Promise<void> {
    const session = (await this.#sessions(project)).find(one => one.name === `${thread}.jsonl`);
    if (!session) throw new Error(`Claude Code keeps no session ${thread} in ${project}.`);
    if (Date.now() - session.changed < RUNNING_MS)
      throw new Error('This session is at work: send once it is done, so that two do not write into it at once.');
    const told = await this.#tell(this.#file(project, thread), session.size, session.changed);
    if (!told.cwd) throw new Error(`The folder session ${thread} worked in is not known, so it cannot be resumed.`);
    const args = [
      '-p',
      '--resume',
      thread,
      ...(model && model !== 'default' ? ['--model', model] : []),
      '--output-format',
      'json',
      text,
    ];
    const ran = await this.io.run(this.command, args, { root: told.cwd, timeoutMs: SEND_MS });
    if (ran.code !== 0)
      throw new Error(
        `${this.command} answered ${ran.code}: ${(ran.err || ran.out).trim().slice(0, 300) || 'nothing'}`,
      );
  }
}
