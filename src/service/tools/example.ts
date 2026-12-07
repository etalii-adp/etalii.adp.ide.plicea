/* What a tool provides to the showcase's example data, in the example/ folder of its backend folder
   (src/service/tools/<set>/<tool>/example/tools-example.ts): what an item of its kind that the examples hold no file of
   starts with, and its document as the project has it now. What it says of such an item, beside what it starts with,
   is in tools-example.yaml beside it, which the build reads (example.mjs) and the example data hands it as data. The
   example data (src/service/backends/_example/) asks the tools through the gatherer of each set, tools-examples.ts,
   by the type of a kind, and names no tool itself. */

/* an item of the project as an example asks it */
export interface ExampleItem {
  readonly id: string;
  readonly name: string;
  /* the kind it is of, by its name */
  readonly kind: string;
  /* true where it was just made, and was not in the example */
  readonly fresh: boolean;
  /* the branch or tag a link leads to, where the item is a link */
  readonly ref?: string;
}

/* What the example data tells a tool: the item asked about, what the tool's tools-example.yaml says, and the project
   as it is now. */
export interface ExampleAsk<Y = unknown> {
  readonly item: ExampleItem;
  readonly data: Y;
  /* whether an item is in the project now */
  has(id: string): boolean;
  /* an item of the project as it is now, by its id, where it is there */
  byId(id: string): ExampleItem | undefined;
  /* the item that had this name in the example, as it is now, where it is still there */
  named(name: string): ExampleItem | undefined;
  /* the items under an item, as they are now */
  childrenOf(id: string): readonly ExampleItem[];
  /* a text with {{part}} filled in from parts; as html, what is filled in is escaped for HTML */
  fill(text: string, parts: Record<string, string>, html?: boolean): string;
  /* a document, its text as a tool reads it, with every item it names under key left out where that item is gone */
  naming(text: string, key: string): string;
}

export interface ToolExample<Y = unknown> {
  /* what an item of the kind that no file of the examples holds starts with: one that was just made, or one a linked
     repository brought */
  unwritten?(ask: ExampleAsk<Y>): string;
  /* the document of an item of the examples, as its tool reads it, as the project has it now: what it names that is
     gone is left out, and what it shows by a name is called what it is called now */
  now?(text: string, ask: ExampleAsk<Y>): string;
}
