/* Local Claude Code projects (etalii.adp spec 119, FR-010c, research R4): the sessions Claude Code keeps on a person's
   own computer, one folder of projects/ for each folder it worked in, one .jsonl file for each session, one JSON line
   for each step. A thread is one session; a message is a line of the user or the assistant.

   A project is either a folder the sessions worked in, with its git worktrees and the spellings of its name that
   differ only in case, or a Claude project of claude.ai whose threads ran on this computer: their sessions begin
   with a wake that names it (chan_...), in whichever folder they worked. Such a project also has its coordinator's
   thread, made of the notes the coordinator sent into its threads, as the coordinator itself runs at claude.ai and
   keeps nothing on this computer. A message is sent by resuming the session with the claude command, in the folder
   it worked in. Read through ide-io only, offered only on a person's own computer. */
import type { ToolCallIo, ToolListed } from '../../../../../../core/platform/service/tool-service';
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
import { PROJECT_IN, titleFrom, unwrap, type Relay } from './envelopes';
import { present } from '../../../../../../core/platform/present';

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
/* how much of a session's file is read to learn what it is: its start, for its folder, its project and its first
   message, and its end, for its title and model; a file of a session can be hundreds of megabytes */
const HEAD = 256 * 1024;
const TAIL = 256 * 1024;
/* how long a look over every folder of projects/ is used again */
const SCAN_MS = 1_000;

/** The thread of a Claude project made of its coordinator's notes. */
export const COORDINATOR = 'coordinator';

/* the parts of a line's message, as Claude Code writes its content: a text, or blocks of text, of a tool's call and of
   its result; thinking is not shown */
function partsOf(content: unknown): Part[] {
  if (typeof content === 'string') {
    return content.trim() ? [{ kind: 'text', text: content }] : [];
  }
  const parts: Part[] = [];
  for (const entry of listOf(content)) {
    const block = readOf(entry);
    if (block.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
      parts.push({ kind: 'text', text: block.text });
    } else if (block.type === 'tool_use') {
      parts.push({
        kind: 'tool',
        name: textOf(block.name) ?? 'tool',
        input: JSON.stringify(block.input ?? {}, null, 2),
      });
    } else if (block.type === 'tool_result') {
      parts.push({
        kind: 'tool',
        name: 'result',
        input: '',
        result: resultOf(block.content),
        ...(block.is_error === true ? { failed: true } : {}),
      });
    }
  }
  return parts;
}
const resultOf = (content: unknown): string =>
  typeof content === 'string'
    ? content
    : listOf(content)
        .map(entry => textOf(readOf(entry).text) ?? '')
        .join('\n');

/* a user's text parts, with the envelopes Claude Code wraps around them turned into what they say */
function unwrapped(parts: Part[]): { parts: Part[]; from?: string; relays: Relay[] } {
  const shown: Part[] = [];
  const relays: Relay[] = [];
  let from: string | undefined;
  for (const part of parts) {
    if (part.kind !== 'text') {
      shown.push(part);
      continue;
    }
    const told = unwrap(part.text);
    shown.push(...told.parts);
    relays.push(...told.relays);
    from ??= told.from;
  }
  return { parts: shown, ...(from ? { from } : {}), relays };
}

/** The message one line of a session's file holds, or null where it holds none that is shown. */
export function messageOf(line: Read): Message | null {
  if ((line.type !== 'user' && line.type !== 'assistant') || line.isSidechain === true || line.isMeta === true) {
    return null;
  }
  const message = readOf(line.message);
  const read = partsOf(message.content);
  const { parts, from } = line.type === 'user' ? unwrapped(read) : { parts: read, from: undefined };
  if (!parts.length) {
    return null;
  }
  const results = parts.every(part => part.kind === 'tool');
  const model = textOf(message.model);
  return {
    id: textOf(line.uuid) ?? `${textOf(line.timestamp) ?? ''}-${line.type}`,
    role: line.type === 'assistant' ? 'assistant' : results ? 'tool' : 'user',
    ...(from ? { from } : {}),
    ...(textOf(line.timestamp) ? { at: textOf(line.timestamp) } : {}),
    parts,
    ...(model && model !== '<synthetic>' ? { model } : {}),
  };
}

/** The lines of a file's text that are whole, as JSON, and how many bytes they took. */
export function linesOf(text: string): { lines: Read[]; used: number } {
  const end = text.lastIndexOf('\n');
  if (end < 0) {
    return { lines: [], used: 0 };
  }
  const lines: Read[] = [];
  for (const line of text.slice(0, end).split('\n')) {
    if (!line.trim()) {
      continue;
    }
    try {
      lines.push(readOf(JSON.parse(line)));
    } catch {
      /* a line that is no JSON is not shown */
    }
  }
  return { lines, used: new TextEncoder().encode(text.slice(0, end + 1)).length };
}

/* the lines of a piece of a file that are whole: a piece read from its middle drops its first, cut line */
function wholeLinesOf(text: string, cut: boolean): Read[] {
  return linesOf(cut ? text.slice(text.indexOf('\n') + 1) : text).lines;
}

/* the text of a user line, as Claude Code writes it: a string, or blocks of text */
const userTextOf = (line: Read): string | undefined => {
  if (line.type !== 'user' || line.isMeta === true || line.isSidechain === true) {
    return undefined;
  }
  const content = readOf(line.message).content;
  if (typeof content === 'string') {
    return content;
  }
  const texts = listOf(content)
    .map(entry => readOf(entry))
    .filter(block => block.type === 'text')
    .map(block => textOf(block.text) ?? '');
  return texts.length ? texts.join('\n') : undefined;
};

/* what a session's file says of itself, as last read */
interface Told {
  readonly size: number;
  readonly changed: number;
  readonly cwd?: string;
  /* the claude.ai project it was started from */
  readonly project?: string;
  readonly title: string;
  readonly model?: string;
}

/* one session on the computer: the folder of projects/ it is in, and its file */
interface Session {
  readonly id: string;
  readonly folder: string;
  readonly path: string;
  readonly size: number;
  readonly changed: number;
  readonly told: Told;
}

/* the folder a project of folders is known by: its name in lower case, without the worktree it may be */
const WORKTREE = /--claude-worktrees-.*$/i;
const folderKeyOf = (name: string): string => name.replace(WORKTREE, '').toLowerCase();
/* the folder sessions worked in, without the worktree of it they may have worked in */
const cwdOutOfWorktree = (cwd: string): string => cwd.replace(/[\\/]\.claude[\\/]worktrees[\\/].*$/, '');
const isClaudeProject = (id: string): boolean => /^chan_[A-Za-z0-9]+$/.test(id);

const PROJECTS = 'projects';
const decoder = new TextDecoder();

/* The Claude sessions of this computer, read from their files. */
export class LocalSource implements Source {
  readonly id = 'local' as const;
  readonly sends = true;
  /* what each session's file said, by its path, while its size and time stay as they were */
  readonly #told = new Map<string, Told>();
  /* the coordinator's notes each session's file held, by its path, and how far it was read */
  readonly #relays = new Map<string, { used: number; relays: Relay[] }>();
  #scan?: { at: number; sessions: Promise<Session[]> };

  constructor(
    readonly io: ToolCallIo,
    readonly folder: string,
    readonly command: string,
  ) {}

  #root(): string {
    return `${this.folder}/${PROJECTS}`;
  }
  #checked(project: string): string {
    if (!/^[^/\\]+$/.test(project) || /^\.+$/.test(project)) {
      throw new Error(`${project} is no local project.`);
    }
    return project;
  }

  /* the start and the end of a file, so much as tells what it is */
  async #ends(path: string, size: number): Promise<Read[]> {
    if (size <= HEAD + TAIL) {
      return linesOf(decoder.decode(await this.io.files.read(path))).lines;
    }
    const [head, tail] = await Promise.all([
      this.io.files.readFrom(path, 0, HEAD),
      this.io.files.readFrom(path, size - TAIL, TAIL),
    ]);
    return [...wholeLinesOf(decoder.decode(head.slice(0, HEAD)), false), ...wholeLinesOf(decoder.decode(tail), true)];
  }

  /* what a session's file says of itself, read again only once it changed */
  async #tell(path: string, size: number, changed: number): Promise<Told> {
    const known = this.#told.get(path);
    if (known && known.size === size && known.changed === changed) {
      return known;
    }
    let cwd: string | undefined;
    let project: string | undefined;
    let named: string | undefined;
    let first: string | undefined;
    let model: string | undefined;
    let users = 0;
    for (const line of await this.#ends(path, size)) {
      cwd ??= textOf(line.cwd);
      /* the last title wins: Claude Code writes it again and again as a session goes on */
      if (line.type === 'custom-title') {
        named = textOf(line.customTitle) ?? named;
      } else if (line.type === 'ai-title' && !named) {
        named = textOf(line.aiTitle);
      } else if (line.type === 'summary') {
        named = textOf(line.summary) ?? named;
      }
      const text = userTextOf(line);
      if (text !== undefined && users < 8) {
        users++;
        project ??= PROJECT_IN.exec(text)?.[1];
        first ??= titleFrom(text);
      }
      if (line.type === 'assistant') {
        const said = textOf(readOf(line.message).model);
        if (said && said !== '<synthetic>') {
          model = said;
        }
      }
    }
    const title = (named ?? first ?? '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Untitled session';
    const told: Told = {
      size,
      changed,
      ...(cwd ? { cwd } : {}),
      ...(project ? { project } : {}),
      title,
      ...(model ? { model } : {}),
    };
    this.#told.set(path, told);
    return told;
  }

  /* every session on the computer, once each: a session copied to a second folder, as when a folder was renamed,
     is the one that changed last */
  async #sessions(): Promise<Session[]> {
    const now = Date.now();
    if (this.#scan && now - this.#scan.at < SCAN_MS) {
      return this.#scan.sessions;
    }
    const sessions = this.#look();
    this.#scan = { at: now, sessions };
    sessions.catch(() => (this.#scan = undefined));
    return sessions;
  }
  async #look(): Promise<Session[]> {
    let folders: readonly ToolListed[];
    try {
      folders = await this.io.files.list(this.#root());
    } catch {
      throw new Error(
        `Claude Code keeps no projects in ${this.folder}: set the Claude Code folder in the tool's settings.`,
      );
    }
    const byId = new Map<string, Session>();
    for (const folder of folders.filter(one => one.folder)) {
      let files: readonly ToolListed[];
      try {
        files = await this.io.files.list(`${this.#root()}/${folder.name}`);
      } catch {
        continue;
      }
      for (const file of files) {
        if (file.folder || !file.name.endsWith('.jsonl')) {
          continue;
        }
        const id = file.name.slice(0, -'.jsonl'.length);
        const known = byId.get(id);
        if (known && known.changed >= file.changed) {
          continue;
        }
        const path = `${this.#root()}/${folder.name}/${file.name}`;
        const told = await this.#tell(path, file.size, file.changed).catch(() => undefined);
        if (!told) {
          continue;
        }
        byId.set(id, { id, folder: folder.name, path, size: file.size, changed: file.changed, told });
      }
    }
    return [...byId.values()];
  }

  /* the sessions of a project: of a claude.ai project those it names, of a folder those of it and its worktrees */
  async #of(project: string): Promise<Session[]> {
    this.#checked(project);
    const sessions = await this.#sessions();
    if (isClaudeProject(project)) {
      return sessions.filter(one => one.told.project === project);
    }
    const key = folderKeyOf(project);
    const found = sessions.filter(one => folderKeyOf(one.folder) === key);
    if (!found.length) {
      throw new Error(`Claude Code keeps no project ${project} in ${this.folder}.`);
    }
    return found;
  }

  async #session(project: string, thread: string): Promise<Session> {
    if (!/^[A-Za-z0-9-]+$/.test(thread)) {
      throw new Error(`${thread} is no Claude Code session.`);
    }
    const found = (await this.#of(project)).find(one => one.id === thread);
    if (!found) {
      throw new Error(`Claude Code keeps no session ${thread} in ${project}.`);
    }
    return found;
  }

  async projects(): Promise<Project[]> {
    const sessions = await this.#sessions();
    const latest = (of: Session[]): string => new Date(Math.max(...of.map(one => one.changed))).toISOString();
    const projects: Project[] = [];
    /* the projects of folders, each known by its folder that is no worktree, where it has one */
    const byKey = new Map<string, Session[]>();
    for (const session of sessions) {
      const key = folderKeyOf(session.folder);
      byKey.set(key, [...(byKey.get(key) ?? []), session]);
    }
    for (const of of byKey.values()) {
      const own = of.filter(one => !WORKTREE.test(one.folder));
      const counted = new Map<string, number>();
      for (const one of own.length ? own : of) {
        counted.set(one.folder, (counted.get(one.folder) ?? 0) + 1);
      }
      const id = [...counted.entries()].sort((one, other) => other[1] - one[1])[0][0];
      const cwd = of.map(one => one.told.cwd).find(Boolean);
      projects.push({ id, name: cwd ? cwdOutOfWorktree(cwd) : id, updated: latest(of) });
    }
    /* the claude.ai projects whose threads ran here */
    const byProject = new Map<string, Session[]>();
    for (const session of sessions) {
      if (session.told.project) {
        byProject.set(session.told.project, [...(byProject.get(session.told.project) ?? []), session]);
      }
    }
    for (const [id, of] of byProject) {
      const folders = [
        ...new Set(
          of
            .map(one => one.told.cwd)
            .filter(Boolean)
            .map(one => cwdOutOfWorktree(present(one, 'one'))),
        ),
      ];
      projects.push({
        id,
        name: `Claude project ${id}${folders.length === 1 ? ` (${folders[0]})` : ''}`,
        updated: latest(of),
      });
    }
    return projects.sort((one, other) => (other.updated ?? '').localeCompare(one.updated ?? ''));
  }

  async threads(project: string): Promise<Thread[]> {
    const now = Date.now();
    const of = await this.#of(project);
    const threads: Thread[] = of.map(session => ({
      id: session.id,
      title: session.told.title,
      state: now - session.changed < RUNNING_MS ? 'running' : 'idle',
      updated: new Date(session.changed).toISOString(),
      ...(session.told.model ? { model: session.told.model } : {}),
    }));
    if (isClaudeProject(project)) {
      const relays = await this.#coordinator(of);
      threads.push({
        id: COORDINATOR,
        title: 'Coordinator',
        state: 'unknown',
        ...(relays.at(-1)?.at ? { updated: present(relays.at(-1), 'relays.at(-1)').at } : {}),
      });
    }
    return threads.sort((one, other) => (other.updated ?? '').localeCompare(one.updated ?? ''));
  }

  /* the coordinator's notes in the sessions of a claude.ai project, each once, in the order they were sent; a file is
     read on from where it was read last */
  async #coordinator(of: Session[]): Promise<Array<Relay & { thread: string }>> {
    const all: Array<Relay & { thread: string }> = [];
    for (const session of of) {
      let kept = this.#relays.get(session.path);
      if (!kept || kept.used > session.size) {
        kept = { used: 0, relays: [] };
      }
      if (kept.used < session.size) {
        const { lines, used } = linesOf(decoder.decode(await this.io.files.readFrom(session.path, kept.used)));
        const relays = [...kept.relays];
        for (const line of lines) {
          const text = userTextOf(line);
          if (text?.includes('<relay')) {
            relays.push(...unwrap(text).relays);
          }
        }
        kept = { used: kept.used + used, relays };
        this.#relays.set(session.path, kept);
      }
      all.push(...kept.relays.map(relay => ({ ...relay, thread: session.told.title })));
    }
    const seen = new Set<string>();
    return all
      .filter(relay => {
        const sign = `${relay.at ?? ''}\u0000${relay.text}`;
        if (seen.has(sign)) {
          return false;
        }
        seen.add(sign);
        return true;
      })
      .sort((one, other) => (one.at ?? '').localeCompare(other.at ?? ''));
  }

  async messages(project: string, thread: string, after?: string): Promise<Messages> {
    if (thread === COORDINATOR && isClaudeProject(project)) {
      const relays = await this.#coordinator(await this.#of(project));
      const items: Message[] = relays
        .filter(relay => !after || (relay.at ?? '') > after)
        .map((relay, at) => ({
          id: `coordinator-${relay.at ?? at}`,
          role: 'assistant',
          from: 'Coordinator',
          ...(relay.at ? { at: relay.at } : {}),
          parts: [{ kind: 'text', text: `${relay.text}\n\n_To: ${relay.thread}_` }],
        }));
      return { items, cursor: relays.at(-1)?.at ?? after ?? '' };
    }
    const at = after && /^\d+$/.test(after) ? Number(after) : 0;
    const session = await this.#session(project, thread);
    let bytes: Uint8Array;
    try {
      bytes = await this.io.files.readFrom(session.path, at);
    } catch {
      throw new Error(`Claude Code keeps no session ${thread} in ${project}.`);
    }
    const { lines, used } = linesOf(decoder.decode(bytes));
    const items = lines.map(messageOf).filter((one): one is Message => one !== null);
    return { items, cursor: String(at + used) };
  }

  watch(project: string, _chosen: string | undefined, changed: (topic: string) => void): () => void {
    const claude = isClaudeProject(project);
    const watched = new Map<string, () => void>();
    const tell = (names: string[]): void => {
      changed('threads');
      for (const name of names) {
        if (name.endsWith('.jsonl')) {
          changed(`messages:${name.slice(0, -'.jsonl'.length)}`);
          if (claude) {
            changed(`messages:${COORDINATOR}`);
          }
        }
      }
    };
    /* the folders the project's sessions are in, and any folder that comes, as a worktree or a new thread's */
    const follow = async (): Promise<void> => {
      this.#scan = undefined;
      const folders = new Set((await this.#of(project).catch(() => [])).map(one => one.folder));
      if (!claude) {
        for (const entry of await this.io.files.list(this.#root()).catch(() => [])) {
          if (entry.folder && folderKeyOf(entry.name) === folderKeyOf(project)) {
            folders.add(entry.name);
          }
        }
      }
      for (const folder of folders) {
        if (!watched.has(folder)) {
          watched.set(folder, this.io.files.watch(`${this.#root()}/${folder}`, tell));
        }
      }
    };
    /* the folder a project of folders is named by is watched at once, before the others are looked up */
    if (!claude) {
      watched.set(project, this.io.files.watch(`${this.#root()}/${this.#checked(project)}`, tell));
    }
    void follow();
    const root = this.io.files.watch(this.#root(), () => {
      void follow().then(() => {
        changed('threads');
      });
    });
    return () => {
      root();
      for (const stop of watched.values()) {
        stop();
      }
      watched.clear();
    };
  }

  async models(project: string, thread?: string): Promise<Model[]> {
    const own =
      thread && thread !== COORDINATOR
        ? (await this.threads(project)).find(one => one.id === thread)?.model
        : undefined;
    return own && !MODELS.some(model => model.id === own) ? [...MODELS, { id: own, label: own }] : [...MODELS];
  }

  async send(project: string, thread: string, text: string, model?: string): Promise<void> {
    if (thread === COORDINATOR) {
      throw new Error(
        'The coordinator of a Claude project runs at claude.ai: send it a message in the project’s chat there.',
      );
    }
    const session = await this.#session(project, thread);
    if (Date.now() - session.changed < RUNNING_MS) {
      throw new Error('This session is at work: send once it is done, so that two do not write into it at once.');
    }
    const cwd = session.told.cwd;
    if (!cwd) {
      throw new Error(`The folder session ${thread} worked in is not known, so it cannot be resumed.`);
    }
    const args = [
      '-p',
      '--resume',
      thread,
      ...(model && model !== 'default' ? ['--model', model] : []),
      '--output-format',
      'json',
      /* a message that starts with a dash is still a message, never an option of the command */
      text.startsWith('-') ? ` ${text}` : text,
    ];
    const ran = await this.io.run(this.command, args, { root: cwd, timeoutMs: SEND_MS });
    if (ran.code !== 0) {
      throw new Error(
        `${this.command} answered ${ran.code}: ${(ran.err || ran.out).trim().slice(0, 300) || 'nothing'}`,
      );
    }
  }
}
