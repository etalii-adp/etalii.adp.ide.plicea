/* The vocabulary of the contract between the page and its tools (contract.ts): the shapes of the data a tool reads and
   hands back, defined here and implemented by the page, never taken from it. What comes from the storage is defined
   there and named here; the rest is what a tool hands the page: a sheet of the Properties, the entries of the Toolbox,
   and the commands of the Edit menu it takes. The shape of what one tool
   keeps is in the folder of that tool. checks.mjs holds that this file imports nothing of src/core/client/portal/ide/ (the second
   architecture review, recommendation 4). */
import type { ComponentType, VNode } from 'preact';
import type { Point, Problem, Severity, ViewMode } from '../../storage';

export type {
  AgentMessage,
  ConversationInfo,
  CanvasView as View,
  ChangedFile,
  Changelist,
  CheckoutWay,
  Commit,
  CommitDetails,
  Compared,
  DeepReadonly,
  DocMode,
  Done,
  FileNamed,
  FileOf,
  GitRef,
  GitRemote,
  HostingServiceInfo,
  IconChoice,
  IconGroup,
  ItemInDocument,
  LinkableDocument,
  LinkableItem,
  Outgoing,
  ResetWay,
  Shelved,
  ShelvedFile,
  UpdateWay,
  Item,
  KindInfo,
  KindName,
  Note,
  NoteBox,
  NoteChange,
  Point,
  ItemChecked,
  Problem,
  Relation,
  RepoLink,
  Severity,
  ToolName,
  ViewMode,
  Vcs,
} from '../../storage';

/* The log of the Git tool window, as the window's state keeps it: the repository whose commits show, which is every one
   ('*'), the project's own (nothing) or a linked one by the id of its link; what it is kept to; and the commit that is
   selected, by its hash and the repository it is of, as two repositories may have a commit by one hash. */
export interface GitLog {
  root: string;
  branch: string | null;
  user: string | null;
  days: number | null;
  search: string;
  selected: string;
  selectedOf: string;
}

/* What a tool found wrong with the document it shows, as the Problems tool window lists it beside what is wrong with
   the project's files: how bad it is, in words, and what picking it in the list selects in the tool, where it says. */
export interface ToolProblem {
  readonly severity: Severity;
  readonly message: string;
  readonly select?: (() => void) | undefined;
}
/** A problem as the Problems list it: what the storage found wrong with the project's files, or what a tool reported,
    which selects what it is about when it is picked. */
export interface ShownProblem extends Problem {
  readonly select?: () => void;
  /* what is done from its row where it is not a file to open as text: a step that was refused and can be taken again,
     or taking it out of the list (a failure of something that was done, which stays until it is dismissed) */
  readonly step?: FailedStep;
}
/* a step offered beside a failure: what its button says, and what it does */
export interface FailedStep {
  readonly label: string;
  readonly run: () => void;
}

/* something to choose: what is kept, and what it is called */
export type Choice = readonly [value: string, label: string];
/* A field of a part of a tool that can be changed: a text, a longer one (long), a tick (tick, where a text that is
   not empty is a tick), or one of a list (options). set is told what it holds once it was changed. A field of
   several things that do not have the same (differs) holds nothing and says that they differ, until one is set for
   all of them. */
export interface PropField {
  field: string;
  set: (value: string) => void;
  options?: readonly Choice[];
  /* a list of options that is searched: the field shows what is chosen, and opens on a box that finds an option by
     what it is called as it is typed, which is what seek says it searches ("Search functions") */
  seek?: string;
  long?: boolean;
  tick?: boolean;
  lock?: boolean;
  differs?: boolean;
  /* what is typed into it where it is no text: a number (within min and max, by step), a date, or a date and a time;
     set is told what was typed, '' where it was emptied. A browser tells a date at every digit of it: a year that is
     half typed (0002) is for the tool to pass over */
  input?: 'number' | 'date' | 'datetime-local';
  min?: number | undefined;
  max?: number | undefined;
  step?: number | undefined;
  /* what an empty field says it takes */
  hint?: string | undefined;
  /* what a number is counted in, said at the end of its field (km/h) */
  unit?: string | undefined;
}
/* several things a part of a tool has, each of which can be taken away, and the ones that can be added */
export interface PropMany {
  many: readonly Choice[];
  options: readonly Choice[];
  add: (value: string) => void;
  remove: (value: string) => void;
  lock?: boolean;
}
/* One of a palette, each shown in its color: what is kept, what it is called, and the color as a style has it.
   swatch is the one that is picked; one that is none of them picks none. A palette of several things that do not
   have the same color (differs) picks none and says that they differ. */
export type Swatch = readonly [value: string, label: string, css: string];
export interface PropSwatches {
  swatch: string;
  swatches: readonly Swatch[];
  set: (value: string) => void;
  lock?: boolean;
  differs?: boolean;
}
/* A number between two bounds: a slider, and the number it holds beside it, told once the slider is let go. What the
   slider holds is kept under `slider`, so that the `set` of a sheet's rows stays one shape over the whole union of
   controls, and a field of one knows the shape of none of the others. */
export interface PropSliderValue {
  value: number;
  min: number;
  max: number;
  step: number;
  set: (value: number) => void;
  /* what it is counted in, said after the number it holds (°) */
  unit?: string | undefined;
  /* nothing is set yet: the slider stands at its least and says so */
  unset?: boolean;
}
export interface PropSlider {
  slider: PropSliderValue;
  lock?: boolean;
}
/* A value stepped through a list: the value it holds, with a button on each side of it, − at the left and + at the
   right, which step it through the list. say is what the value is shown as, where what it holds is not what it is
   said ("2" is said "+2x"). */
export interface PropStepper {
  stepper: string;
  among: readonly string[];
  set: (value: string) => void;
  say?: string | undefined;
  lock?: boolean;
}
/* something that is done to a part of a tool, as taking it away */
export interface PropAction {
  action: string;
  icon: string;
  /* told the button that was pressed, which what it opens is placed at */
  run: (button: HTMLElement) => void;
}
/* The Properties tool window shows a sheet: groups of rows, and a row is a label with a text or a control. */
export type PropControl =
  | { name: 1; lock: boolean }
  | { icon: 1; lock: boolean }
  | { mode: 1 }
  | { all: 1 }
  | { ref: 1 }
  | PropField
  | PropMany
  | PropSwatches
  | PropSlider
  | PropStepper
  | PropAction;
/* a row: its label, its text or control, whether the text is said in red, and what takes its value back to what it was
   before it was changed, as a button at its end (as a scenario's change is taken back to what the diagram says) */
export type PropRow = [
  label: string,
  value: string | PropControl,
  red?: boolean | number | undefined,
  back?: (() => void) | undefined,
];
export type PropGroup = [title: string, rows: PropRow[]];
export type Falsy = false | null | undefined | '' | 0;
export interface PropSheet {
  icon: string;
  color?: string | undefined;
  title: string;
  subtitle: string;
  groups: Array<PropGroup | Falsy>;
}

/* something that can be added, or a way to work: an icon in a color, with square a small square of that color, as
   the steps of a diagram have, or a drawing of its own, as a primitive of a drawing has; key is the key that chooses
   a way */
/* A setting of a tool, which the Settings dialog shows at every level and the tool reads as what holds
   (host.shell.setting): what it is called among the tool's settings, its label, whether it is a choice, a toggle or a
   text, what can be chosen, what it is where nothing sets it, and the page of the dialog it is on, which is Tools where
   it names none. */
export interface ToolSetting {
  readonly key: string;
  readonly label: string;
  /* what the setting is for, said in a tooltip beside its name in the Settings dialog */
  readonly about?: string;
  /* a secret, as an API key, is kept by the program for the person or the host instance and never shown again: a
     page learns only whether it is set (true), and the tool's service reads it (toolSecrets.<kind>.<key>) */
  readonly kind: 'choice' | 'toggle' | 'text' | 'secret' | 'entries' | 'drawn';
  /* what draws a setting no field of the dialog is made for, as the colors of a language, below its name: kept as one
     text, in a form of the tool's own */
  readonly draws?: ComponentType<DrawnSetting>;
  /* whether it can be set while its tool is switched off or does not run here, as what is said by it holds all the
     same */
  readonly whileOff?: true;
  /* the columns of each entry of a list of entries, a row of fields each, which a person adds to, takes from and puts
     in another order, as the endpoints of OSM Overpass: kept as one text, the JSON of its entries (each an id and the
     texts of its text columns). A secret column is kept for each entry as a secret of its own, by the column's key, _
     and the entry's id (toolSecrets.<kind>.<column>_<id>), never in the list */
  readonly columns?: readonly EntryColumn[];
  /* a setting only a person or the host instance sets, never a project or a workspace, as a folder or a command on the
     person's own computer: kept as toolOwn.<kind>.<key> (etalii.adp spec 119, FR-010c) */
  readonly own?: true;
  /* whether the dialog says under it what it comes to on the computer the program runs on, as the program a path leads
     to and its version: the tool's service says it (ToolService.found, by the setting's key) */
  readonly found?: true;
  /* shown in the panel only while another of the tool's settings, by its key, has one of these values (FR-010) */
  readonly shownWhen?: { readonly key: string; readonly is: readonly string[] };
  readonly options?: ReadonlyArray<readonly [string, string]>;
  readonly placeholder?: string;
  readonly fallback: string | boolean;
  readonly page?: string;
}
/* what a setting its tool draws itself is given (ToolSetting.draws): the text that holds, '' where nothing sets it, what
   it is called, whether it cannot be set here, and what sets it at the level the dialog keeps its changes at, or takes
   it away there */
export interface DrawnSetting {
  readonly value: string;
  readonly label: string;
  readonly locked: boolean;
  readonly change: (value: string | undefined) => void;
}
/* a column of a list of entries (ToolSetting.columns) */
export interface EntryColumn {
  readonly key: string;
  readonly label: string;
  readonly kind: 'text' | 'secret' | 'choice';
  /* what can be chosen of a choice: the first where the entry says none */
  readonly options?: ReadonlyArray<readonly [string, string]>;
  /* whether the order of the entries counts only among those that hold the same choice: one moves past those alone */
  readonly orders?: true;
  readonly placeholder?: string | ((entry: Readonly<Record<string, string>>) => string);
  /* why what was typed in it is refused, where it is: the field says so and keeps what it held */
  readonly refused?: (value: string, entry: Readonly<Record<string, string>>) => string | undefined;
}
export interface ToolboxEntry {
  readonly id: string;
  readonly label: string;
  readonly icon?: string;
  readonly color?: string;
  readonly square?: boolean;
  readonly drawing?: VNode;
  readonly key?: string | undefined;
  /* how a way is worked with, where its gestures are not to be seen: said with its name where the pointer rests */
  readonly hint?: string;
  /* an entry that is also drawn on what the tool shows: a click chooses it as a way to work (it stays pressed), and
     the tool then places it with a click (place: it takes one place, and can be dragged there too) or draws it place
     by place, a right click ending it (places: it is never dragged) */
  readonly draws?: 'place' | 'places';
}
export interface ToolboxGroup {
  readonly title: string;
  readonly entries: readonly ToolboxEntry[];
  /* a group that shows folded until it is opened, as the less used ones of a large Toolbox do */
  readonly folded?: boolean;
  /* a group whose entries are two beside each other, as the ways to work are, and each on a row of its own in a
     Toolbox that is narrow */
  readonly two?: boolean;
}

/* The ways to work on what the document area shows, group by group: which of them is chosen, and what is told when
   another is. The one who is told says what it offers anew, with the way that is chosen from then on. */
export interface Ways {
  readonly groups: readonly ToolboxGroup[];
  readonly chosen: string;
  readonly choose: (way: string) => void;
}

/* the commands, in the order a menu has them, and what each is called; its key is KEYS of its name, as the Keymap has
   it now. Of two keys of which one is the other with Shift held as well, the one with Shift comes first, as that is
   the press the other one is too */
export const EDITS = [
  ['cut', 'Cut'],
  ['copy', 'Copy'],
  ['paste', 'Paste'],
  ['duplicate', 'Duplicate'],
  ['selectAll', 'Select All'],
  ['toFront', 'Bring to Front'],
  ['forward', 'Bring Forward'],
  ['toBack', 'Send to Back'],
  ['backward', 'Send Backward'],
  ['remove', 'Delete'],
] as const;
export type EditCommand = (typeof EDITS)[number][0];
export type Edits = Partial<Record<EditCommand, (() => void) | string>>;

/* an entry of the Toolbox that is held over the document area, and the point of the page the pointer is at */
export interface HeldEntry {
  readonly entry: string;
  readonly at: Point;
}

/* What the document area offers the Toolbox (ide-toolbox): what it adds to, the groups of what can be added, why nothing
   can be when that is so, and how an entry is added, at a point of the page where it was dropped, or where it goes by
   itself; and the ways to work on it, where it has any. */
export interface Offer {
  readonly icon: string;
  readonly color: string;
  readonly name: string;
  readonly what: string;
  readonly groups: readonly ToolboxGroup[];
  readonly locked?: string;
  /* onto what an entry is dragged, as the Toolbox says it: the canvas, the diagram, the page */
  readonly onto: string;
  readonly add: (entry: string, at?: Point) => void | Promise<void>;
  /* told while an entry is dragged: which one is over what shows and at which point of the page, and nothing once it
     left it, was let go or was given up, so that what shows can say where it would go */
  readonly over?: ((held: HeldEntry | null) => void) | undefined;
  readonly ways?: Ways | undefined;
  /* what a field that searches the entries says it searches, as "Search shapes": without it there is no field */
  readonly search?: string | undefined;
}

/* what the controls of a sheet ask for (PageProperties.on); the name and the icon get their element, for what was typed and for where the
   icon picker goes */
export interface PropActions {
  rename: (field: HTMLInputElement) => void;
  icon: (button: HTMLElement) => void;
  mode: (mode: ViewMode) => void;
  all: (on: boolean) => void;
  ref: (ref: string) => void;
}
