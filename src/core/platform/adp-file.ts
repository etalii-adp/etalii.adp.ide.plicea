/* What an .adp file holds once it is read: the settings of a folder, the settings of one person for it, and what
   identifies a document that is a file of its own. Shapes alone: src/core/disk reads and writes them. */
export interface Place {
  x: number;
  y: number;
}
export interface Box extends Place {
  width: number;
  height: number;
}
/* an element of a level: a folder with an .adp of its own, one file whose name, kind, icon and the colour of its icon
   are kept here, or one file that is an .adp of its own and holds them itself */
export interface Entry {
  id: string;
  folder?: string;
  file?: string;
  name?: string;
  kind?: string;
  icon?: string;
  colour?: string;
  /* the tools added to a file element, as the .NET xUnit tests to a project file: their types without a version */
  tools?: string[];
  /* the keys its kind lets the entry of a file carry beside these (entry-keys.ts), as the version of NVG a NATO
     Vector Graphics file is read as; written after these, in the order its kind lists them */
  keys?: Record<string, string>;
}
/* where an element of the level is on its canvas, by the element's id */
export interface PlaceLine extends Place {
  place: string;
}
/* an arrow on the canvas, from one element of the level to another */
export interface FlowLine {
  from: string;
  to: string;
}
/* a note on the canvas, by its own id: who added it and when, its colour, its box, and its text as Markdown. A note of
   an element (of) is that element shown as a note in the place of its card: its text is the element's own file, and
   the line keeps none (text is empty then). */
export interface NoteLine {
  note: string;
  of?: string;
  by: string;
  at: string;
  colour: string;
  box: Box;
  text: string;
}
export type CanvasLine = PlaceLine | FlowLine | NoteLine;
export const isPlace = (line: CanvasLine): line is PlaceLine => 'place' in line;
export const isFlow = (line: CanvasLine): line is FlowLine => 'from' in line;
export const isNote = (line: CanvasLine): line is NoteLine => 'note' in line;

/* What is known of a section of a web page beside its HTML, by the id of the section's element in page.html
   (project-format.md, section 12.2). */
export interface SectionLine {
  id: string;
  name: string;
  type?: SectionKind | undefined;
  /* the id of the item of the project the section is, where its component is one of the project's own */
  component?: string | undefined;
  binding?: string;
  refresh?: string;
  /* the section needs a binding and has none */
  unbound?: true;
}
export const SECTION_TYPES = [
  'nav',
  'hero',
  'cards',
  'map',
  'chart',
  'form',
  'table',
  'footer',
  'title',
  'drop',
] as const;
export type SectionKind = (typeof SECTION_TYPES)[number];

/* where a link leads: a repository ("." for the one the project is in), a branch or tag, and a root folder in it */
export interface KeptLink {
  repository: string;
  ref?: string;
  root?: string;
}
export type View = 'logical' | 'files';
/* The account of a user, in the user's .adp of a data folder (spec 101, the folder contract, section 3): what the
   user signs in with, whether the user may, and when the account was made. Nothing that authenticates is here. */
export const ACCOUNT_STATES = ['active', 'locked'] as const;
export type AccountState = (typeof ACCOUNT_STATES)[number];
export interface AccountLine {
  email: string;
  state: AccountState;
  created: string;
}
/* a user's settings that belong to no project, by the names the Identity service has for them */
export type KeptSettings = Record<string, string | boolean | number>;

export interface Settings {
  /* the lines of comment before the first key, each with its # */
  header: string[];
  id: string;
  name: string;
  kind: string;
  icon?: string;
  /* the colour its icon is drawn in, where that is not the colour of its kind */
  colour?: string;
  view?: View;
  showAllFiles?: boolean;
  accepts?: string[];
  /* the tools added to it, as the .NET xUnit tests to a folder of tests: their types without a version */
  tools?: string[];
  link?: KeptLink;
  children: Entry[];
  /* what is on the canvas, in the order it was put there */
  canvas: CanvasLine[];
  /* of a web page alone: where its components come from, the components that can be added to it, and what is known
     of its sections */
  from?: string | undefined;
  components?: string[] | undefined;
  sections?: SectionLine[] | undefined;
  /* of a user of a data folder alone: the account, and the settings that belong to no project */
  account?: AccountLine;
  settings?: KeptSettings;
}
export interface UserSettings {
  header: string[];
  view?: View;
  showAllFiles?: boolean;
  /* the places a person gave the elements for themselves */
  canvas: PlaceLine[];
}

/* what identifies a document that is an .adp of its own (project-format.md, section 11) */
export interface DocumentIdentity {
  /* the lines of comment before the first key, each with its # */
  header: string[];
  id: string;
  name: string;
  /* its kind as the file names it, with its version */
  kind: string;
  icon?: string | undefined;
  /* the colour its icon is drawn in, where that is not the colour of its kind */
  colour?: string | undefined;
}
