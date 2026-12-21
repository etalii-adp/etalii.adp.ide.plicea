/* What a tool's page asks its own service, and what its service may reach to answer (etalii.adp spec 119, part A,
   contracts/tool-calls.md). A tool declares its calls in its service/service.ts (`calls`), each with the arguments it
   takes as an agent function's parameters say them, so that the program checks them before the call runs; a page
   reaches them through `host.service` (src/core/client/common/tool/contract.ts), for an item of the tool's kind. The
   program hands each call a ToolServiceHost: the tool's own secrets and settings for the person who asks, data of its
   own kept in the program's data folder, and the pages to tell of a change. No call answers a key: what a call
   answers goes to a page, and a page never learns a secret. */
import type { ToolIo } from '../kind';
import type { AgentParameters } from './agent';

/** What the program offers a tool's service where it runs (ide-io's offer): whether it runs on a person's own
    computer, the online version in a browser, and whether its tools may run commands and reach the network. */
export interface ToolOffer {
  readonly ownComputer: boolean;
  readonly online: boolean;
  readonly processes: boolean;
  readonly network: boolean;
}

/** What a call is handed beside its arguments. */
export interface ToolServiceHost {
  /** the item the call is made for, and the project it is in, by their ids */
  readonly item: string;
  readonly project: string;
  /** the account that asks, by its id */
  readonly account: string;
  /** a secret of the tool's own settings (toolSecrets.<kind>.<key>): the person's own, else the host instance's */
  secret: (key: string) => Promise<string | undefined>;
  /** a setting of the tool's own (toolSettings.<kind>.<key>, or toolOwn.<kind>.<key> for one only a person or the host
      instance sets), as the levels say it for this person in this project; undefined where no level sets it */
  setting: (key: string) => Promise<string | boolean | undefined>;
  /** what the tool kept for this person under a name, in the program's data folder; null where nothing is kept */
  kept: (name: string) => Promise<string | null>;
  keep: (name: string, text: string) => Promise<void>;
  forget: (name: string) => Promise<void>;
  /** tells the pages that show an item of the tool's kind in the project, under a topic of the tool's own */
  push: (topic: string, body: unknown) => void;
  readonly offered: ToolOffer;
  /** where the project and the file of the item are on the computer the program runs on, as absolute paths; none
      where the project is no folder there, as in the online version */
  readonly where?: { readonly root: string; readonly file: string };
  /** what the tool may reach on the computer the program runs on, as ide-io offers it to the tool that declares it
      (its tool.ts io); where the program offers none, as the online version, every face of it refuses */
  io: (tool: ToolDeclaring) => ToolCallIo;
}

/** A tool as it says what it reaches: its kind and its io (src/core/platform/kind.ts). */
export interface ToolDeclaring {
  readonly kind?: { readonly called: string };
  readonly named?: { readonly label: string };
  readonly io?: ToolIo;
}
/** What a folder holds, one entry. */
export interface ToolListed {
  readonly name: string;
  readonly folder: boolean;
  readonly size: number;
  readonly changed: number;
}
/** ide-io's faces, as a call reaches them without importing what only a program on a computer has. */
export interface ToolCallIo {
  /** the home folder of the person the program runs for */
  readonly home: string;
  readonly files: {
    read: (path: string) => Promise<Uint8Array>;
    /** what a file holds from a byte on: all of the rest, or as many bytes as length says */
    readFrom: (path: string, at: number, length?: number) => Promise<Uint8Array>;
    list: (path: string) => Promise<readonly ToolListed[]>;
    watch: (path: string, changed: (names: string[]) => void) => () => void;
  };
  run: (
    command: string,
    args: readonly string[],
    within: { readonly root: string; readonly cwd?: string; readonly timeoutMs?: number },
  ) => Promise<{ readonly code: number; readonly out: string; readonly err: string }>;
  /** starts a command that runs on (a program a person runs from the tool), telling what it says line by line and
      how it ended; answers once it started, with how to stop it. With input it takes what is written to it, and with
      bytes what it writes is told as it comes, unsplit, as a program that speaks a protocol of its own needs (a
      debugger's Debug Adapter Protocol) */
  start: (
    command: string,
    args: readonly string[],
    within: {
      readonly root: string;
      readonly cwd?: string;
      readonly env?: Readonly<Record<string, string>>;
      readonly input?: boolean;
    },
    told: {
      out: (line: string, err: boolean) => void;
      exit: (code: number) => void;
      bytes?: (chunk: Uint8Array) => void;
    },
  ) => Promise<{ readonly pid: number; stop: () => void; write?: (data: string | Uint8Array) => void }>;
  ask: (address: string, init?: RequestInit) => Promise<Response>;
}

/** One call a tool's page may make. */
export interface ToolCall<A = Record<string, unknown>, R = unknown> {
  /** what it does, for a person reading a problem it caused */
  readonly title: string;
  /** what it takes, held before it runs as an agent function's arguments are */
  readonly arguments: AgentParameters;
  run: (args: A, host: ToolServiceHost) => Promise<R> | R;
}

/** A tool's calls, by their names. */
// oxlint-disable-next-line typescript/no-explicit-any -- each call takes arguments of its own, which its validated arguments check before it runs
export type ToolCalls = Readonly<Record<string, ToolCall<any, unknown>>>;

/** The names of kept data are plain parts of a path under the tool's own folder: letters, digits, dot, dash and
    underscore, never a part of dots alone. */
export function keptNameRefused(name: string): string | undefined {
  const parts = name.split('/');
  if (!name || parts.some(part => !/^[A-Za-z0-9._-]+$/.test(part) || /^\.+$/.test(part))) {
    return `${JSON.stringify(name)} is no name of kept data: plain parts of a path, of letters, digits, dot, dash and underscore.`;
  }
  return undefined;
}
