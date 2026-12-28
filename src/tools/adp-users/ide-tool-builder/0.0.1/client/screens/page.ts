/* The page of the Tool builder: what the tool is, what it is applied to, the tools it is made with and what it reaches,
   as a form; and beside it the code there is of it, what that lacks, and what it came to when it was last checked,
   tested, tried out or built. The agent writes the code with the functions of the service (service/calls/), and a
   person has the same done here with a button. */
import type { Shown } from '../../../../../../core/client/portal/tool/kit';
import type { AppliesTo, Applies, BuilderDocument, Reaches, ToolIs } from '../../document';
import type { Came, Standing } from '../../format/answers';
import type { Details } from '../../format/edits';
import type { CodeFinding, FoundIcons, KnownTool } from '../../format/work';

export type BuilderShown = Shown<BuilderDocument>;
/** What a person can have done with the code, by the names of the calls. */
export type Doing = 'start_code' | 'copy_tool' | 'new_version' | Came['did'] | 'unload' | 'trust';

export interface BuilderPage {
  readonly shown: BuilderShown;
  readonly doc: BuilderDocument;
  readonly locked: boolean;
  /** whether anything can be done with the code from this page: a guest of a collaboration looks */
  readonly canDo: boolean;
  /** how the tool stands; none until the service answered */
  readonly standing: Standing | undefined;
  readonly tools: readonly KnownTool[];
  /** what the code came to last, whoever asked */
  readonly came: Came | undefined;
  readonly doing: Doing | undefined;
  set: (change: Details) => void;
  apply: (change: Partial<Applies>) => void;
  reach: (change: Partial<Reaches>) => void;
  need: (tool: string) => void;
  usual: () => void;
  /** has something done, once what was typed is saved */
  run: (what: Doing, args?: Readonly<Record<string, unknown>>) => void;
  open: (path: string, at?: Pick<CodeFinding, 'line' | 'column'>) => void;
  copy: () => void;
  version: () => void;
  icon: () => void;
  /** the icons that show what is asked */
  icons: (words: string) => Promise<FoundIcons>;
  trust: () => void;
}
export interface Dialogs {
  readonly copy: (page: BuilderPage) => void;
  readonly version: (page: BuilderPage) => void;
  readonly icon: (page: BuilderPage) => void;
  readonly trust: (page: BuilderPage) => void;
}

/** What a tool is, in the words of the form. */
export const IS: Readonly<Record<ToolIs, readonly [label: string, about: string]>> = {
  diagram: ['Diagram', 'Elements and the relations between them, on a canvas.'],
  designer: ['Designer', 'A form or a page with parts that are filled in.'],
  editor: ['Editor', 'A text that is typed, in a language of its own.'],
  none: ['None of these', 'A library for other tools, or a tool that offers functions alone.'],
};
export const TO: Readonly<Record<AppliesTo, readonly [label: string, about: string]>> = {
  file: ['A file', 'An item is a file, known by how its name ends.'],
  folder: ['A folder', 'An item is a folder, with the files in it that belong to it.'],
  items: ['Items of other tools', 'A person adds it to an item or a folder with Add Tool.'],
  nothing: ['Nothing', 'It has no items: other tools take its code.'],
};
/** The kinds a tool is often added to; more are typed, each as the type of its kind. */
export const OFTEN = ['adp/structure-group', 'git:repository'] as const;
/** What a button says while it is done. */
export const BUSY: Readonly<Record<Doing, string>> = {
  start_code: 'The code is being written',
  copy_tool: 'The tool is being copied',
  new_version: 'The new version is being made',
  check: 'The code is being checked',
  run_tests: 'The tests run',
  try_out: 'The tool is being tried out',
  build: 'The tool is being built',
  load: 'The tool is being built and loaded',
  unload: 'The tool is being unloaded',
  trust: 'Your answer is being kept',
};

/** The groups a known tool is offered in. */
export function groupOf({ folder }: KnownTool): 'Libraries' | 'IDE' | 'Tools' {
  if (folder.startsWith('src/tools/libraries/')) {
    return 'Libraries';
  }
  return folder.startsWith('src/tools/ide/') || folder.startsWith('src/tools/base/') ? 'IDE' : 'Tools';
}
