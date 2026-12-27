/* What a tool's part of the program is given with a call. */
import type { ToolCallIo, ToolDeclaring, ToolOffer, ToolServiceHost } from './tool-service';
import type { AgentFunctionMeta, AgentParameters } from './agent';

/** What a tool is handed to say what a setting of its own comes to (ToolFound). */
export interface ToolFoundHost {
  /** a setting of the tool's own, as the Settings dialog holds it now, with what waits for OK */
  setting: (key: string) => Promise<string | boolean | undefined>;
  readonly offered: ToolOffer;
  /** the folder of the project; none where it is no folder of a computer, as in the online version */
  readonly root?: string;
  /** the computer the program runs on, as Node.js names its system and its processor (win32, linux, darwin; x64,
      arm64), and a folder of the program's own data the tool keeps the programs in that it fetched (ToolFetchable);
      none in the online version */
  readonly system?: { readonly platform: string; readonly arch: string; readonly programs: string };
  io: (tool: ToolDeclaring) => ToolCallIo;
}
/** Says what a setting comes to on the computer the program runs on, in a few words the Settings dialog shows under it,
    as the program a path leads to and its version; empty where there is nothing to say. What it throws is said as what
    is wrong with the setting. A ToolSetting with `found` asks it, by the setting's key. */
export type ToolFound = (host: ToolFoundHost) => Promise<string>;

/** What is wrong with a setting that its tool can put right itself, as a program that is not on the computer and can be
    downloaded and installed (as IntelliJ offers for Git): a ToolFound throws it in place of a plain Error. The
    Settings dialog says the message under the setting with a button of the label, and where the person presses it the
    program runs `run`, which answers the value the setting takes, as the path of the program it installed. */
export class ToolFetchable extends Error {
  readonly fetch: { readonly label: string; readonly run: (told?: ToolFetching) => Promise<string> };

  constructor(
    message: string,
    fetch: { readonly label: string; readonly run: (told?: ToolFetching) => Promise<string> },
  ) {
    super(message);
    this.fetch = fetch;
  }
}

/** A file of a program a tool fetched: its path inside the program's folder, with forward slashes, what it holds, and
    whether it is a program the system runs. */
export interface ToolFetchedFile {
  readonly path: string;
  readonly bytes: Uint8Array;
  readonly runs?: boolean;
}
/** What a tool is handed while it puts a setting right (ToolFetchable.fetch.run), where the program that asks follows
    it: how far it is, which the Settings dialog shows; a signal that ends where the person cancels; and writing the
    files of the program it fetched into a folder of a name under the tool's programs (ToolFoundHost.system.programs),
    whole or not at all, which answers the folder. */
export interface ToolFetching {
  progress: (done: number, of: number) => void;
  readonly signal: AbortSignal;
  put: (folder: string, files: readonly ToolFetchedFile[]) => Promise<string>;
}

/** One call a tool's page may make. */
export interface ToolCall<A = Record<string, unknown>, R = unknown> {
  /** what it does, for a person reading a problem it caused */
  readonly title: string;
  /** what it takes, held before it runs as an agent function's arguments are */
  readonly arguments: AgentParameters;
  run: (args: A, host: ToolServiceHost) => Promise<R> | R;
  /** True where it only reads what the tool shows, so that a guest of a collaboration may have it answered by the host's
      page while it looks at the item (etalii.adp spec 102, ask): what it answers leaves the host's computer. A call
      without it is refused to a guest. */
  readonly looked?: true;
  /** where the agent a person set may make it too, on an item of the tool's kind, as building, running or debugging a
      program: what it is told of it, and what it answers in words. Its name is the call's, after the name of the
      tool's agent form (src/core/service/workspace/agent/tools.ts), so a call the agent makes is named in letters,
      digits and _ alone. Its meta has a title and an effect, as every function of a tool has (test/unit/agent-meta.test.ts) */
  readonly agent?: ToolCallAgent<A, R>;
}
/** What the agent is told of a call it may make, and how what it answers is said to it. */
export interface ToolCallAgent<A = Record<string, unknown>, R = unknown> {
  /** true where it reaches beyond the project, as a call to a service on the network does: MCP's openWorldHint */
  readonly openWorld?: true;
  readonly description: string;
  readonly meta: AgentFunctionMeta;
  /** the name before the call's own, where the tool has no agent form to name it by and its kind's is no name to read:
      letters, digits and _ */
  readonly family?: string;
  /** what the call answered, in words a model reads well */
  said: (answer: R, args: A) => string;
  /** the same where the words need what the call ran with, as an answer that holds nothing because a service does not
      run: asked in the place of `said` where it is there */
  saidWith?: (answer: R, args: A, host: ToolServiceHost) => Promise<string>;
}

/** A tool's calls, by their names. */
// oxlint-disable-next-line typescript/no-explicit-any -- each call takes arguments and gives an answer of its own, which its validated arguments check before it runs
export type ToolCalls = Readonly<Record<string, ToolCall<any, any>>>;

/** The names of kept data are plain parts of a path under the tool's own folder: letters, digits, dot, dash and
    underscore, never a part of dots alone. */
export function keptNameRefused(name: string): string | undefined {
  const parts = name.split('/');
  if (!name || parts.some(part => !/^[A-Za-z0-9._-]+$/.test(part) || /^\.+$/.test(part))) {
    return `${JSON.stringify(name)} is no name of kept data: plain parts of a path, of letters, digits, dot, dash and underscore.`;
  }
  return undefined;
}
