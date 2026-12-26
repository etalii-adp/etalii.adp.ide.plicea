/* What a tool's page asks its own service, and what its service may reach to answer (etalii.adp spec 119, part A,
   contracts/tool-calls.md). A tool without a kind that a person adds to an item answers calls for the items it was
   added to. A tool declares its calls in its service/service.ts (`calls`), each with the arguments it
   takes as an agent function's parameters say them, so that the program checks them before the call runs; a page
   reaches them through `host.service` (src/core/client/common/tool/contract.ts), for an item of the tool's kind. The
   program hands each call a ToolServiceHost: the tool's own secrets and settings for the person who asks, data of its
   own kept in the program's data folder, and the pages to tell of a change. No call answers a key: what a call
   answers goes to a page, and a page never learns a secret. */
import type { ToolIo } from '../kind';
import type { AgentFunctionMeta, AgentParameters } from './agent';
import type { FolderFinding } from './findings';
import type { ToolWorkers } from './tool-work';

/** What the program offers a tool's service where it runs (ide-io's offer): whether it runs on a person's own
    computer, the online version in a browser, and whether its tools may run commands and reach the network. */
export interface ToolOffer {
  readonly ownComputer: boolean;
  readonly online: boolean;
  readonly processes: boolean;
  readonly network: boolean;
}

/** The trust of a project (ToolServiceHost.trust): what the person who asks answered when they were asked whether
    the project may run its own code, undefined where they were not asked yet; and, only in a call a page of that
    person makes, never in one of the agent, a way to answer: true trusts it, false does not, undefined forgets the
    answer. It is kept for that person on this computer, and never in the project. */
export interface ToolTrust {
  answered: () => Promise<boolean | undefined>;
  readonly answer?: (trusted: boolean | undefined) => Promise<void>;
}

/** The history of a Git repository, as a tool reads it (ToolServiceHost.repository). It is read, never changed; where
    the project is a folder of the repository, or a link leads to one, it is the history of that folder, and the paths
    are from there. Every commit is one that is no merge. */
export interface ToolRepository {
  /** the commit it stands at, whose history it is */
  readonly head: string;
  /** the folder of the repository it is the history of, with / between its folders; empty for all of it */
  readonly within: string;
  /** every commit with the moment it was committed, in seconds since 1970, the oldest first */
  commits: () => Promise<ReadonlyArray<{ readonly hash: string; readonly at: number }>>;
  /** what commits changed, in the order they are asked; without the sizes of the files, each 0 then, where those are
      not needed, which is sooner */
  changes: (hashes: readonly string[], sizes?: boolean) => Promise<readonly ToolRepositoryChange[]>;
  /** every file there was at a moment, in seconds since 1970, or there is now, with its size in bytes, 0 where the clone
      has not the file */
  files: (moment?: number) => Promise<ReadonlyArray<{ readonly path: string; readonly size: number }>>;
}
/** A commit with who wrote it and the files it made, changed or took away, each with its size from then on. */
export interface ToolRepositoryChange {
  readonly hash: string;
  readonly author: string;
  readonly subject: string;
  readonly files: ReadonlyArray<{
    readonly path: string;
    readonly change: 'added' | 'modified' | 'deleted';
    readonly size: number;
  }>;
}

/** What a tool's service found wrong in a file, where it tells it as it finds it (ToolServiceHost.found): how bad it
    is, where it starts, from 1, and where it ends where the service says so, and what the program that found it calls
    it, as E0308. */
export interface FoundInFile {
  readonly message: string;
  readonly severity: 'error' | 'warning' | 'remark';
  readonly line: number;
  readonly column: number;
  readonly endLine?: number;
  readonly endColumn?: number;
  readonly code?: string;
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
  /** a setting of another tool that this one is made of, by the name that tool's settings are kept under, as the levels
      say it: the .NET Project reads where dotnet is of the .NET library. Never a secret */
  settingOf: (tool: string, key: string) => Promise<string | boolean | undefined>;
  /** what the tool kept for this person under a name, in the program's data folder; null where nothing is kept */
  kept: (name: string) => Promise<string | null>;
  keep: (name: string, text: string) => Promise<void>;
  forget: (name: string) => Promise<void>;
  /** tells the pages that show an item of the tool's kind in the project, under a topic of the tool's own */
  push: (topic: string, body: unknown) => void;
  /** has the folder checks (FolderChecks) of the item and of what is under it run again, as after its packages were
      installed or it was built, which writes files no check follows one by one */
  readonly checkAgain?: () => void;
  /** how far the folder check (FolderChecks) of the item is and what it found, once one that is under way ended, or
      after so many milliseconds where it did not; undefined where its kind has none */
  readonly checked?: (waitMs: number) => Promise<ToolChecked | undefined>;
  /** Tells what a source found wrong in files of the project, as a language service does when it has it and not when
      it is asked (etalii.adp spec 126): `source` is who found it, as the name of the language service, and each file
      is named by its path from the project's root folder, with what was found in it. What a source says of a file
      replaces what it said of that file before, and a file with nothing is clean. The Problems list it for everyone
      who has the project open. `forgets` takes away all a source told, or all the tool told where none is named. It
      may be kept and called after the call that was handed it was answered, until the project is closed. */
  readonly found?: (source: string, files: Readonly<Record<string, readonly FoundInFile[]>>) => void;
  readonly forgets?: (source?: string) => void;
  /** Has the service told which files of the project changed, whoever changed them, each by its path from the
      project's root folder, until what it answers is called, and told once that the project closed, where it asks
      that; as `found`, it may be kept until then. */
  readonly follows?: (changed: (paths: readonly string[]) => void, closed?: () => void) => () => void;
  readonly offered: ToolOffer;
  /** a folder of the program's data the tool keeps the programs in that it made or fetched, as an analyser it compiled,
      made where it is not there yet; the same one its settings install into (ToolFoundHost.system). The online version
      keeps none */
  programs?: () => Promise<string>;
  /** where the project and the file of the item are on the computer the program runs on, as absolute paths; none
      where the project is no folder there, as in the online version. For an item under a link to a repository that is
      checked out on that computer the root is the folder the link leads to, and `at` is where the link is from the
      project's root folder, with / between its folders: a file of that folder is `<at>/<path from the root>` in the
      project. Elsewhere `at` is empty. `fixed` where it is read through a link that follows a branch or a tag, whose
      files nobody changes here */
  readonly where?: { readonly root: string; readonly file: string; readonly at?: string; readonly fixed?: boolean };
  /** The history of the repository the item is, or is in: the project's, or the one the nearest link leads to. It is
      read on a person's computer and in the online version alike. Refused where there is no commit yet */
  readonly repository?: () => Promise<ToolRepository>;
  /** the workers of the tool and of the tools it needs, for work that takes longer than an answer may
      (src/core/platform/service/tool-work.ts): there wherever a call is answered; only a test that makes a host by hand
      leaves it out */
  readonly worker?: ToolWorkers;
  /** whether the person who asks trusts the project to run its own code on this computer (etalii.adp spec 126,
      FR-029): there where the program runs on the folders of a computer; none in the online version, which runs no
      programs */
  readonly trust?: ToolTrust;
  /** the JSON Schemas of the settings the .adp of an element of each kind keeps, of the tools the project runs, with
      those they are made of (each tool's settings-schema.json): what a tool that checks or completes such files holds
      them to */
  readonly settingsSchemas?: () => readonly object[];
  /** the text of a file of the project as it is on disk, by its address from the project's root: undefined where
      there is none, it is no text or it is larger than a text a tool reads at once. Wherever Plicea runs, the online
      version included, as a file a document names beside it is read (the schema of a JSON file) */
  readonly text?: (address: string) => Promise<string | undefined>;
  /** the names of what a folder of the project holds, files and folders alike, by the folder's address from the
      project's root ('' for the root itself): none where it is no folder of the project. Wherever Plicea runs, the
      online version included, as the files a document is made of beside it are found (the parts of a description) */
  readonly names?: (folder: string) => Promise<readonly string[]>;
  /** the address of the item from the project's root folder: of its file, or of its folder where it is one */
  readonly address?: string;
  /** the address, from the project's root folder, of the file the tool keeps of the item (ToolNamed.keeps), whether or
      not there is one yet; undefined where the tool keeps none */
  readonly keeps?: string;
  /** Writes the whole texts of files of the project, each by its address from the project's root, as one command of
      the person who asks, under a label the history lists it by: all of them are written or none, and one Undo takes
      all of it back (etalii.adp spec 126, FR-017). Refused, with nothing written, where one of them is not there, is
      no text or cannot be changed, as a file a link brings at a fixed version or one that is read-only on disk. A
      text that is the file as it is writes nothing. There wherever a page or the agent makes the call */
  readonly rewrite?: (label: string, texts: Readonly<Record<string, string>>) => Promise<void>;
  /** Makes files of the project with these texts, each at its address from the project's root, as rewrite writes those
      that are there. Refused, with nothing written, where one of them is there already or its folder is not */
  readonly create?: (label: string, texts: Readonly<Record<string, string>>) => Promise<void>;
  /** what the tool may reach on the computer the program runs on, as ide-io offers it to the tool that declares it
      (its tool.ts io); where the program offers none, as the online version, every face of it refuses */
  io: (tool: ToolDeclaring) => ToolCallIo;
  /** the text of the file of the item's document as it is now, for a call that reads what it does from it, as the saved
      requests of a REST client; refused where the item has none */
  readonly document?: () => Promise<string>;
}

/** What the folder check of an item came to: while one waits or runs, what the last one that ended came to. */
export interface ToolChecked {
  readonly state: 'off' | 'waiting' | 'checking' | 'checked' | 'failed';
  readonly errors: number;
  readonly warnings: number;
  readonly missing: readonly string[];
  readonly by: string;
  /** each in a file by its path from the item's folder, or of the item as a whole where that is empty */
  readonly findings: readonly FolderFinding[];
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
/** How a command runs: in a folder inside the root, with what its environment has beside the program's own, and the
    folders that come first on its PATH, as that of a program a person named by its path, so that what it starts in
    turn finds the same one. */
export interface ToolRunIn {
  readonly root: string;
  readonly cwd?: string;
  readonly env?: Readonly<Record<string, string>>;
  readonly path?: readonly string[];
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
    /* input is what the command reads, to its end, as the source a compiler is handed */
    within: ToolRunIn & { readonly timeoutMs?: number; readonly input?: string },
  ) => Promise<{ readonly code: number; readonly out: string; readonly err: string }>;
  /** starts a command that runs on (a program a person runs from the tool), telling what it says line by line and
      how it ended; answers once it started, with how to stop it. With input it takes what is written to it, and with
      bytes what it writes is told as it comes, unsplit, as a program that speaks a protocol of its own needs (a
      debugger's Debug Adapter Protocol) */
  start: (
    command: string,
    args: readonly string[],
    within: ToolRunIn & { readonly input?: boolean },
    told: {
      out: (line: string, err: boolean) => void;
      exit: (code: number) => void;
      bytes?: (chunk: Uint8Array) => void;
    },
  ) => Promise<{ readonly pid: number; stop: () => void; write?: (data: string | Uint8Array) => void }>;
  /** where a command the tool declares is found on the PATH, as its whole path; undefined where it is not there */
  locate: (command: string) => Promise<string | undefined>;
  ask: (address: string, init?: RequestInit) => Promise<Response>;
  /** speaks over a WebSocket with a program the tool started on this computer, at the loopback alone (ws://127.0.0.1,
      ws://localhost or ws://[::1]), as a debugger speaks with the inspector of Node.js; for a tool that declares
      loopback in its io. Answers once it is open, with how to write to it and close it; what it writes is told as text,
      and its end once */
  connect: (
    address: string,
    told: { message: (text: string) => void; closed: () => void },
  ) => Promise<{ send: (text: string) => void; close: () => void }>;
  /** calls an address a person entered in the tool's own document, for a tool that declares anyHost in its io, as a
      REST client does: over http or https, and with http2 as gRPC speaks. Answers whatever status it is answered with;
      refused where nothing answers in time */
  call: (asked: HttpAsked) => Promise<HttpAnswered>;
  /** opens a WebSocket, a TCP connection or a UDP socket to an address a person entered, for a tool that declares anyHost
      in its io. What arrives is told as it comes, and its end once. The online version opens WebSockets alone */
  open: (asked: SocketAsked, told: SocketTold) => Promise<SocketOpened>;
}

/** What a tool asks of an address a person entered (ToolCallIo.call). */
export interface HttpAsked {
  readonly address: string;
  readonly method: string;
  /** the headers as they are sent, a name more than once where it is there more than once */
  readonly headers: ReadonlyArray<readonly [string, string]>;
  readonly body?: Uint8Array;
  readonly timeoutMs: number;
  /** the most bytes of the body that are read; what is longer is cut off there */
  readonly most: number;
  /** whether an answer that leads elsewhere is followed; never with http2 */
  readonly follow?: boolean;
  /** true where the certificate of the server is not held to be one this computer trusts */
  readonly untrusted?: boolean;
  /** speaks HTTP/2 from the first byte, as gRPC does, over http as well as https */
  readonly http2?: boolean;
}
/** What it was answered. */
export interface HttpAnswered {
  readonly status: number;
  readonly reason: string;
  /** the version of HTTP it was answered in, as 1.1; empty where that is not known */
  readonly version: string;
  /** the address that answered, which is another than was asked where a redirect was followed */
  readonly address: string;
  readonly redirects: number;
  readonly headers: ReadonlyArray<readonly [string, string]>;
  readonly trailers: ReadonlyArray<readonly [string, string]>;
  readonly body: Uint8Array;
  /** whether the body is only the start of what was answered: it was longer than the most, or did not end in time */
  readonly cut: boolean;
  /** how long each step took, in milliseconds, of those that are known */
  readonly took: HttpTimes;
}
/** How long the steps of a request took, in milliseconds. */
export interface HttpTimes {
  readonly lookup?: number;
  readonly connect?: number;
  readonly secure?: number;
  readonly first?: number;
  readonly all: number;
}
/** A connection a tool opens (ToolCallIo.open): a WebSocket at its address, as wss://example.org/feed, or TCP or UDP at a
    host and a port, as tcp://example.org:43. */
export interface SocketAsked {
  readonly kind: 'websocket' | 'tcp' | 'udp';
  readonly address: string;
  /** TLS over TCP; a WebSocket says so in its address */
  readonly secure?: boolean;
  readonly untrusted?: boolean;
  /** the headers and the subprotocols a WebSocket is asked with */
  readonly headers?: ReadonlyArray<readonly [string, string]>;
  readonly protocols?: readonly string[];
  readonly timeoutMs: number;
}
/** What a connection tells: what arrived, as the text it is or as bytes, and that it ended, with why where that is known. */
export interface SocketTold {
  readonly heard: (data: string | Uint8Array) => void;
  readonly closed: (why: string) => void;
}
/** A connection that is open. */
export interface SocketOpened {
  /** a few words of what it was opened to, as the address that answered or the subprotocol it chose */
  readonly said: string;
  readonly send: (data: string | Uint8Array) => void;
  readonly close: () => void;
}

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
  constructor(
    message: string,
    readonly fetch: { readonly label: string; readonly run: (told?: ToolFetching) => Promise<string> },
  ) {
    super(message);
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
