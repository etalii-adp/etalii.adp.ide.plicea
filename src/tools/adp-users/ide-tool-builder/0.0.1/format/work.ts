/* What the Tool builder's service asks its worker (worker/worker.ts), and what it is answered: plain data, handed from one
   thread to the other. The files of a tool are texts by their paths in the folder of its code. */
import type { BuilderDocument } from '../document';

export type Texts = Readonly<Record<string, string>>;

/** The code of a tool: what its .adpt says, and its files. */
export interface ToolCode {
  readonly doc: BuilderDocument;
  readonly files: Texts;
  /** the code of the tools it needs that are built in the same project, each by its id, with its version */
  readonly beside?: Readonly<Record<string, { readonly version: string; readonly files: Texts }>>;
}

export type Asked =
  | ({ readonly do: 'check' } & ToolCode)
  | ({ readonly do: 'build' } & ToolCode)
  | ({ readonly do: 'test'; readonly only?: string } & ToolCode)
  | ({ readonly do: 'try'; readonly text?: string; readonly call?: string; readonly args?: object } & ToolCode)
  | { readonly do: 'copy'; readonly tool: string }
  | { readonly do: 'guide'; readonly topic?: string }
  | { readonly do: 'find'; readonly words: string; readonly tool?: string }
  | { readonly do: 'list'; readonly folder: string }
  | { readonly do: 'read'; readonly path: string; readonly from?: number; readonly lines?: number }
  | { readonly do: 'icons'; readonly words: string }
  | { readonly do: 'tools' };

/** What is wrong in a file of the code, where it starts from 1; in none where the path is empty. */
export interface CodeFinding {
  readonly path: string;
  readonly line: number;
  readonly column: number;
  readonly message: string;
  readonly severity: 'error' | 'warning';
}
export interface Checked {
  readonly findings: readonly CodeFinding[];
}
export interface Built extends Checked {
  /** the files of the package Plicea loads, by their names; none where the code has errors */
  readonly package?: Texts;
}
export interface TestRan {
  readonly file: string;
  readonly name: string;
  readonly ms: number;
  /** why it failed, with where in the code; none where it passed */
  readonly failed?: string;
}
export interface Tested {
  readonly tests: readonly TestRan[];
  readonly said: string;
}
export interface TriedStep {
  readonly step: string;
  readonly fine: boolean;
  readonly said: string;
}
export interface Tried {
  readonly steps: readonly TriedStep[];
}
/** A tool as Plicea holds the source of it, for a copy of it. */
export interface Copied {
  readonly doc: BuilderDocument;
  readonly files: Texts;
  /** how many folders deeper its code is than that of a tool that is built (src/tools/external/github/) */
  readonly deeper: number;
  /** what could not be read of its tool.ts, in words */
  readonly missed: readonly string[];
}
export interface KnownTool {
  readonly tool: string;
  readonly version: string;
  readonly folder: string;
  /** whether it is a kind of item */
  readonly kind?: true;
  /** what the names of its agent functions begin with, where it has any, which those of no other tool may */
  readonly says?: string;
  readonly about: string;
  /** what it offers other tools: its public files */
  readonly faces: readonly string[];
}
export interface FoundIcons {
  readonly icons: ReadonlyArray<{ readonly name: string; readonly label: string }>;
  /** how many more there are than are said */
  readonly more: number;
}
export interface Said {
  readonly said: string;
}
