/* What a tool offers the agent a person set (the MCP half of a tool's agent statement, as the analysis of
   bring-your-own agents put it; an experiment, without a specification yet): what the agent is told of the tool's
   documents, how a document reads to it, and the functions it may call on one. A function works on the document of
   one item, as the tool's own file holds it, and answers in words what it found or did; one that changes the document
   answers the document as it is afterwards, which the program writes as one command of the person who asked, so that
   Undo takes it back and every canvas that shows it follows. Nothing here reads a disk or knows a model. */
import type { ToolWorkers } from './tool-work';

/** The parameters of a function, as JSON Schema describes an object: what the models' APIs and MCP take alike. */
export interface AgentParameters {
  readonly type: 'object';
  readonly properties: Readonly<Record<string, AgentParameter>>;
  readonly required?: readonly string[];
}
/** What a value an agent gives is, as JSON Schema says it: its type, and what it may be. A list says what each of
    its entries is, and an object its members, to any depth, so that a function is given things of their own kinds
    rather than JSON in a text. All of it is held before a function runs (wrongArgs, in the service's agent/tools.ts):
    the type, the choices of a text, the bounds of a number, of a text and of a list, and of an object the members it
    needs and those it does not take, at every depth. What can only be known from the document, as whether a name is
    there, stays the function's to check, entry by entry where it imports many. */
export interface AgentSchema {
  readonly type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
  readonly description?: string;
  /* the choices of a text */
  readonly enum?: readonly string[];
  /* what each entry of a list is */
  readonly items?: AgentSchema;
  /* the members of an object, and those it needs */
  readonly properties?: Readonly<Record<string, AgentSchema>>;
  readonly required?: readonly string[];
  /* the bounds of a number, of the length of a text and of the length of a list */
  readonly minimum?: number;
  readonly maximum?: number;
  readonly minLength?: number;
  readonly maxLength?: number;
  readonly minItems?: number;
  readonly maxItems?: number;
}
/** A parameter of a function: a schema that says what it is for. */
export interface AgentParameter extends AgentSchema {
  readonly description: string;
}
/** What each entry of a list is (a schema of its own, to any depth). */
export type AgentItems = AgentSchema;

/** What calling a function does, for the agent to choose by: whether it only reads, adds and takes nothing away,
    changes what is there, or takes away or writes over what is there; and whether calling it again with the same
    arguments does nothing more (repeatable). Where repeatable is not said, it follows from what it does: an addition
    adds again, a reading, a change and a removal do nothing more. MCP's tool annotations are made of it
    (readOnlyHint, destructiveHint, idempotentHint), and a model is told it in a sentence of the description. */
export type AgentEffectKind = 'reads' | 'adds' | 'changes' | 'removes';
export interface AgentEffect {
  readonly does: AgentEffectKind;
  readonly repeatable?: boolean;
}

/** What a function tells the agent beside its name, description and parameters, so that it picks the right one and
    gives it what it needs: a title a person reads, what calling it does, when to use it rather than another, and a few
    of the arguments it takes, as examples (without "item", which every function of a document takes). All of it is
    told, never run: a function does what it did without it. */
export interface AgentFunctionMeta {
  readonly title: string;
  readonly effect: AgentEffect;
  readonly when?: string;
  readonly examples?: ReadonlyArray<Readonly<Record<string, unknown>>>;
}

/** A file a function shows the agent as it is, as a PDF file, whose pages a model sees with their pictures and layout. Only
    a model whose API takes files in an answer is sent it (src/core/service/workspace/agent/model.ts); any other is told
    so, so the words of the answer say what to do without it. */
export interface AgentFile {
  readonly name: string;
  readonly mediaType: 'application/pdf';
  readonly bytes: Uint8Array;
}

/** What a function answers: its words, and the document as it is afterwards where it changed it, with the name of
    the command that writes it, as History lists it. */
export interface AgentDone<D> {
  readonly said: string;
  readonly file?: AgentFile;
  readonly document?: D | undefined;
  /* the text the file beside the document has from now on (AgentForm.beside), made where it is not there; both files are
     one step of Undo */
  readonly beside?: string;
  readonly label?: string | undefined;
}

/** What a function is told of the document beside it: the keys of its entry in the .adp of its level (as the symbol set
    of NATO Vector Graphics data), and its tool's settings as the project's, the workspace's and the host's levels say
    them (a person's own level is not among them, as for the checks). */
export interface AgentContext {
  readonly keys?: Readonly<Record<string, string>> | undefined;
  readonly settings?: Readonly<Record<string, unknown>> | undefined;
  /* what the tool's service kept for the person the agent works for (src/core/platform/service/tool-service.ts), by the names
     the function's keeps asks for; null where nothing is kept under a name (etalii.adp spec 119) */
  readonly kept?: Readonly<Record<string, string | null>> | undefined;
  /* the name of the file the document is kept in, and the text of the file beside it where the form keeps one
     (AgentForm.beside); no text where that file is not there */
  readonly file?: string;
  readonly beside?: string | undefined;
  /* what the function's prepares made ready before it ran */
  readonly prepared?: unknown;
}

/** What a function may read before it runs, beside the document: a file of the project the document names by its path from
    the folder it is in, as its bytes; refused, in words for the agent, where it is not there. */
export interface AgentFiles {
  readonly bytes: (path: string) => Promise<Uint8Array>;
  /** the files under a folder beside the document, by their paths from the folder the document is in; none where the
      folder is not there. Only a test that makes this by hand leaves it out */
  readonly under?: (folder: string) => Promise<readonly string[]>;
  /** the workers of the tool and of the tools it needs (src/core/platform/service/tool-work.ts); only a test that
      makes this by hand leaves it out */
  readonly worker?: ToolWorkers;
}

export interface AgentFunction<D> {
  /* letters, digits and _, as every API takes a function's name; the program puts the tool's name before it */
  readonly name: string;
  readonly description: string;
  readonly parameters: AgentParameters;
  /* runs on the document of one item; a mistake in what was asked is thrown as an Error, whose words the agent is
     answered with */
  readonly run: (document: D, args: Readonly<Record<string, unknown>>, context?: AgentContext) => AgentDone<D>;
  /* the names of data its tool's service kept that it reads, read for it before it runs (AgentContext.kept) */
  readonly keeps?: (document: D, args: Readonly<Record<string, unknown>>) => readonly string[];
  /* what it needs that takes time to read, as the text of the PDF file a document names, made ready before it runs
     (AgentContext.prepared); a mistake is thrown as an Error, as run's are */
  readonly prepares?: (document: D, args: Readonly<Record<string, unknown>>, files: AgentFiles) => Promise<unknown>;
  /* what it tells the agent beside them; every function of a tool has it (test/unit/agent-meta.test.ts) */
  readonly meta?: AgentFunctionMeta;
}

export interface AgentForm<D> {
  /* the name its functions are known by, before their own: letters, digits and _ */
  readonly name: string;
  /* what the agent is told of the documents of the kind, once, beside what Plicea tells it */
  readonly about: string;
  /* a document from the text of its file, and the text of its file from a document */
  readonly read: (text: string) => D;
  /* was: the text the file has, which a file that says itself what its item is keeps that of */
  readonly write: (document: D, was?: string) => string;
  /* what keeps a document from being read, in words, where its form takes any text as it is: a change that would leave
     such a document is refused before it is written (agent/still-read.ts). A form whose read throws says it that way */
  readonly unread?: (document: D) => string | undefined;
  /* the name of a file the tool keeps in the folder of the document beside it, from the name of the document's file, as
     the registration that holds where its nodes were dragged to: its functions are given its text and may change it
     (AgentContext.beside, AgentDone.beside) */
  readonly beside?: (file: string) => string;
  /* the document as the agent reads it: what it holds, in words and lists a model reads well */
  readonly describe: (document: D) => string;
  readonly functions: ReadonlyArray<AgentFunction<D>>;
}
