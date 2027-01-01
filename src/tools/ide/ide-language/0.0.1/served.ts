/* What a language tool says of its language (etalii.adp spec 126, contracts/language-tool.md): the files it serves and
   where its language service comes from. Everything that is of one language is said here by its tool; the IDE's part
   keeps the sessions, speaks the protocol and offers the same calls for every language. */
import type { ProgramNamed } from '../../../../core/platform/programs';
import type {
  ToolCallIo,
  ToolDeclaring,
  ToolListed,
  ToolOffer,
  ToolServiceHost,
} from '../../../../core/platform/service/tool-service';

/** What a language tool is handed to find its program: its own settings, what the program offers, and ide-io's faces
    for the tool that declares the command. A call's host and a setting's host both fit. */
export interface LanguageFinding {
  setting: (key: string) => Promise<string | boolean | undefined>;
  readonly offered: ToolOffer;
  io: (tool: ToolDeclaring) => ToolCallIo;
}

/** A language service that is a program on the computer the program runs on. */
export interface LanguageProgram {
  /** the tool that declares the command it starts (its tool.ts io) */
  readonly tool: ToolDeclaring;
  /** where the program is on this computer, by the tool's settings or the PATH; refused in words where it is not
      there. Where the program needs something of this computer named to it as it starts, as the runtime it runs on,
      that is said with it (`env`), beside what the tool always starts it with. */
  find: (host: LanguageFinding) => Promise<ProgramNamed & { readonly env?: Readonly<Record<string, string>> }>;
  /** what it is started with: written by the tool, never read from a project */
  readonly arguments: readonly string[];
  readonly env?: Readonly<Record<string, string>>;
  /** what it is handed as it starts, beside what every language service is handed (initializationOptions) */
  options?: (root: string) => unknown;
  /** what it is answered where it asks for a section of settings */
  configuration?: (section: string | undefined) => unknown;
  /** what it is told once it started, as the solution it opens, before any file; `list` names what a folder of the
      project holds, by its path from the project's folder ('' for that folder itself), and `uri` is how a file there
      is named to the language service */
  ready?: (service: {
    tell: (method: string, params: unknown) => void;
    readonly root: string;
    list: (folder: string) => Promise<readonly ToolListed[]>;
    uri: (file: string) => string;
  }) => LanguageReady | undefined | Promise<LanguageReady | undefined>;
  /** how the ways it offers to put a finding right are read, where it says them in a way of its own */
  readonly fixes?: LanguageFixing;
  /** true where it can run code of the project it opens, as build scripts: it starts only in a project a person trusts */
  readonly runsCode?: true;
}

/** What a language service does once it was told what to open. */
export interface LanguageReady {
  /** what it tells once it read the project (the method of its notification): what it finds before that is of a
      project it does not know yet, so it is asked what it finds only from then on */
  readonly until?: string;
}

/** A way to put something right, or to change the code, as a language service of the protocol answers it (a
    CodeAction): its tool reads what is its own in it. */
export type LanguageAction = Readonly<Record<string, unknown>> & { readonly title?: unknown };

/** How the ways a language service offers are read where the protocol's own are not all it uses. */
export interface LanguageFixing {
  /** the ways a way stands for, where it is a group of them (a submenu); undefined for one that is a way itself */
  nested?: (action: LanguageAction) => readonly LanguageAction[] | undefined;
  /** the change (a WorkspaceEdit) of a way the protocol's own asks do not give, asked of the language service;
      undefined for a way the protocol's own asks give */
  change?: (
    action: LanguageAction,
    ask: (method: string, params: unknown) => Promise<unknown>,
  ) => Promise<unknown> | undefined;
}

/** What a language tool is handed to say what the worker is asked of a file: its own settings, the schemas of the
    settings of the tools the project runs, the text of a file of the project, ide-io's faces with what the program
    offers where it runs, the workers of the tool and of those it needs, for what it loads only when asked, what a
    folder of the project holds, and whether a file has the name another tool keeps its documents under. */
export type LanguageAsking = Pick<ToolServiceHost, 'setting' | 'settingsSchemas' | 'text'> &
  Partial<Pick<ToolServiceHost, 'io' | 'offered' | 'worker' | 'names' | 'ownName'>>;

/** A place in a text as the protocol counts it: lines and characters from 0. */
export interface LanguagePosition {
  readonly line: number;
  readonly character: number;
}

/** A language service that is part of Plicea: work of a tool's worker (src/core/platform/service/tool-work.ts), which
    runs wherever Plicea does. */
export interface LanguageBuiltIn {
  /** the tool whose worker answers, by its folder: the language tool itself, or one it needs */
  readonly tool: string;
  /** what it answers of a place, beside what is wrong in a file */
  readonly offers: readonly LanguageOffer[];
  /** What the worker is asked: what is wrong in the text of a file ('check'), or what `offers` names, at a place. The
      worker answers as a language service of the protocol answers the same: a list of diagnostics, the items of a
      completion, a hover, locations, the changes of a rename. Undefined where the file gets no help. A file is named
      by its address and by what the protocol calls it (`uri`), which the places of an answer are named by; `more` is
      what the protocol's request says beside the file and the place, as the new name of a rename. */
  asked: (
    what: 'check' | LanguageOffer,
    file: { readonly address: string; readonly text: string; readonly uri: string },
    position: LanguagePosition | undefined,
    host: LanguageAsking,
    more?: Readonly<Record<string, unknown>>,
  ) => unknown;
}

/** A language, as its tool says it. Exactly one of program and builtIn is there. */
export interface LanguageSaid {
  /** what a person reads, and who the Problems say found a finding */
  readonly name: string;
  /** the endings of the files it serves, as its tool.ts says them (ToolNamed.serves) */
  readonly endings: readonly string[];
  /** what the protocol calls the language of a file, by the file's address */
  id: (file: string) => string;
  readonly program?: LanguageProgram;
  /** a language service that is part of Plicea: the tool whose worker answers, and what it is asked as */
  readonly builtIn?: LanguageBuiltIn;
}

/** How far the language service of a project is. */
export type LanguageState = 'not-installed' | 'off' | 'untrusted' | 'starting' | 'running' | 'resting' | 'stopped';

/** What the pages are told under the topic LANGUAGE: the state of a language in a project changed, or what is marked
    in a file did. */
export const LANGUAGE = 'language';
export interface LanguageTold {
  readonly language: string;
  readonly state: LanguageState;
  /* the file whose marks changed, with them; none where only the state changed */
  readonly file?: string;
  readonly marks?: readonly LanguageMark[];
}

/** What a language service found in a file, with where it ends: what the editor underlines. Lines and columns from 1. */
export interface LanguageMark {
  readonly severity: 'error' | 'warning' | 'remark';
  readonly message: string;
  readonly line: number;
  readonly column: number;
  readonly endLine: number;
  readonly endColumn: number;
  readonly code?: string;
  /* a remark that is only a hint: the least of what a language service says */
  readonly hint?: true;
  /* what it is about is not needed, as a name nothing uses: the editor draws it faded */
  readonly unneeded?: true;
  /* what it is about is not to be used any more: the editor strikes it through */
  readonly deprecated?: true;
}

/** The calls a language service may answer, as `offers` names them. */
export const LANGUAGE_OFFERS = ['describe', 'complete', 'definition', 'uses', 'rename', 'fix'] as const;
export type LanguageOffer = (typeof LANGUAGE_OFFERS)[number];

/** What the state call answers. */
export interface LanguageStateOf {
  readonly name: string;
  readonly state: LanguageState;
  /* why it is not running, in a sentence, where it is not */
  readonly why?: string;
  readonly version?: string;
  /* the memory its program uses, in bytes, where the system says it */
  readonly memory?: number;
  readonly offers: readonly LanguageOffer[];
  /* of a language whose service can run code of the project alone: what the person who asks answered when asked
     whether they trust the project, or that they were not asked yet */
  readonly trust?: LanguageTrust;
}
/** What a person answered about trusting a project to run its own code. */
export type LanguageTrust = 'unasked' | 'refused' | 'trusted';
