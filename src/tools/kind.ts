/* What a tool says of itself to the catalogue, in the tools-kind.ts of its folder: the kind of item it is of. A backend
   serves these as the kinds of the catalogue; a page reads them from the storage, never from here. */

/* what a tool is: a diagram, a designer or an editor */
export type ToolWord = 'Diagram' | 'Designer' | 'Editor';

export interface ToolKind {
  /* what an item of the kind says its kind is */
  name: string;
  /* what the kind belongs to and what it is, as its type has it after adp/, and as its folder is named */
  called: string;
  label: string;
  icon: string;
  colour: string;
  /* how an item is kept: a file suffix, the files of its folder, or '@' for inside its parent's file; without one it
     is a folder of its own */
  stored?: string | readonly string[];
  /* what an item of the kind opens in, and what that is; a kind without one shows what it holds */
  tool?: string;
  word?: ToolWord;
  /* the kinds an item of the kind takes, where the kind decides that: the accepted tools a new item of it starts with,
     which a person changes per item afterwards */
  takes?: readonly string[];
  /* true where the tool is part of the system (src/tools/system.ts): it cannot be taken away, and the code that is no
     tool's may name it, through system.ts alone */
  system?: true;
  /* true where files can be placed in an item of the kind, beside what it accepts */
  holdsFiles?: true;
  /* true where groups and links can be placed in an item of the kind, beside what it accepts */
  holdsGroups?: true;
  /* true where the kind's document is the text of its file, read as text by the page and the stores alike */
  readsAsText?: true;
  /* true where a new item of the kind starts as an empty file */
  startsEmpty?: true;
  /* true where items of the kind are what another tool looks up by name, as an entity looks up the ontology it is of */
  lookedUp?: true;
  /* the lists the tool offers a choice from, by their names */
  options?: Readonly<Record<string, readonly string[]>>;
  /* true where the tool reads and writes real files; until a tool does, a real workspace opens its documents as text
     (research R8) */
  files?: boolean;
  /* true where the document its tool reads is the text of its file as it is, with nothing around it */
  text?: boolean;
  /* true where, until its tool reads and writes real files, a real workspace shows an item of the kind with its tool
     from the text of its file, read-only, and changes it as text alone */
  shownFromText?: boolean;
  /* true where a new item of the kind takes what the level it is added to takes, as a group does */
  inherits?: boolean;
  /* true where a plain file of a level whose name ends in the kind's stored ending can be made an item of it from the
     file's context menu, keeping the file */
  adopts?: boolean;
  /* where an item of the kind can be started (the Run menu lists it): 'started' where a run of it starts at once, and
     'queued' where it waits for its turn, as a suite of tests does; the kinds that are queued are what Run All Tests
     runs */
  run?: 'started' | 'queued';
  /* true where a level that says nothing of what it takes takes items of the kind */
  everywhere?: boolean;
  /* true for the one kind a new project's first document, which says what the New Project wizard was told, is of */
  brief?: boolean;
  /* the areas of a new project (the New Project wizard) that take items of the kind, beside the kinds an area names
     itself */
  areas?: readonly string[];
  /* what the New Project wizard offers of the tool among the tools a team thinks with: the option it is picked by and
     what that says, and the one item a new project then starts with and what that says */
  offer?: ToolOffer;
}

export interface ToolOffer {
  /* what the option and the recipe are known by: km-<id> and knowledge-<id> */
  readonly id: string;
  readonly option: string;
  readonly about: string;
  readonly item: string;
  readonly itemAbout: string;
}

/* The tool a kind is of: its type as the files of a project name it (adp/structure-group@0.0.1) without its version.
   Whatever asks what tool a type is of asks here, so a type is read in one way. */
export const toolOf = (type: string): string => type.replace(/@.*$/, '');
