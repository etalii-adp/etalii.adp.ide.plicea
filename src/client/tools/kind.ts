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
  /* the kinds an item of the kind takes, where the kind decides that */
  takes?: readonly string[];
  /* the lists the tool offers a choice from, by their names */
  options?: Readonly<Record<string, readonly string[]>>;
  /* true where the tool reads and writes real files; until a tool does, a real workspace opens its documents as text
     (research R8) */
  files?: boolean;
}
