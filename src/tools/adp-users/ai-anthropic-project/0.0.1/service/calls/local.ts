/* Local Claude Code projects (etalii.adp spec 119, FR-010c, research R4): the sessions Claude Code keeps on a person's
   own computer, one folder of projects/ for each folder it worked in, one .jsonl file for each session, one JSON line
   for each step. A thread is one session; a message is a line of the user or the assistant.

   A project is either a folder the sessions worked in, with its git worktrees and the spellings of its name that
   differ only in case, or a Claude project of claude.ai whose threads ran on this computer: their sessions begin
   with a wake that names it (chan_...), in whichever folder they worked. Such a project also has its coordinator's
   thread, made of the notes the coordinator sent into its threads, as the coordinator itself runs at claude.ai and
   keeps nothing on this computer. A message is sent by resuming the session with the claude command, in the folder
   it worked in. Read through ide-io only, offered only on a person's own computer. */
import { type Message, type Model, type Part, type Read, listOf, readOf, textOf } from '../../format/read';
import { type Relay, unwrap } from './envelopes';
import { ignored } from '../../../../../../core/log';

/* a session whose file changed this recently is taken to be at work */
export const RUNNING_MS = 60_000;
/* the models a message is sent with, as Claude Code names them; the session's own is added */
export const MODELS: readonly Model[] = [
  { id: 'default', label: 'Default' },
  { id: 'opus', label: 'Opus' },
  { id: 'sonnet', label: 'Sonnet' },
  { id: 'haiku', label: 'Haiku' },
];
/* how long a resumed session may take to answer */
export const SEND_MS = 15 * 60_000;
/* how much of a session's file is read to learn what it is: its start, for its folder, its project and its first
   message, and its end, for its title and model; a file of a session can be hundreds of megabytes */
export const HEAD = 256 * 1024;
export const TAIL = 256 * 1024;
/* how long a look over every folder of projects/ is used again */
export const SCAN_MS = 1_000;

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
    } catch (error) {
      /* a line that is no JSON is not shown */ ignored('ai-anthropic-project/local')(error);
    }
  }
  return { lines, used: new TextEncoder().encode(text.slice(0, end + 1)).length };
}

/* the lines of a piece of a file that are whole: a piece read from its middle drops its first, cut line */
export function wholeLinesOf(text: string, cut: boolean): Read[] {
  return linesOf(cut ? text.slice(text.indexOf('\n') + 1) : text).lines;
}

/* the text of a user line, as Claude Code writes it: a string, or blocks of text */
export const userTextOf = (line: Read): string | undefined => {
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
export interface Told {
  readonly size: number;
  readonly changed: number;
  readonly cwd?: string;
  /* the claude.ai project it was started from */
  readonly project?: string;
  readonly title: string;
  readonly model?: string;
}

/* one session on the computer: the folder of projects/ it is in, and its file */
export interface Session {
  readonly id: string;
  readonly folder: string;
  readonly path: string;
  readonly size: number;
  readonly changed: number;
  readonly told: Told;
}

/* the folder a project of folders is known by: its name in lower case, without the worktree it may be */
export const WORKTREE = /--claude-worktrees-.*$/i;
export const folderKeyOf = (name: string): string => name.replace(WORKTREE, '').toLowerCase();
/* the folder sessions worked in, without the worktree of it they may have worked in */
export const cwdOutOfWorktree = (cwd: string): string => cwd.replace(/[\\/]\.claude[\\/]worktrees[\\/].*$/, '');
export const isClaudeProject = (id: string): boolean => /^chan_[A-Za-z0-9]+$/.test(id);

export const PROJECTS = 'projects';
export const decoder = new TextDecoder();
