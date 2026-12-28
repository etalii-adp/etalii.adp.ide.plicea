/* What a designer of sheets of mathematics says of its own sheets, and what a drawing of one works with. The MathML and
   the OpenMath designer share all that a sheet does: its cards and steps, the caret and its keys, the menus and what
   the others who share it do. What differs is how a file is read and written and what is made of a formula's text, and
   that is a SheetForm, which each of them hands in. */
import type {
  Collaborator,
  Doing,
  HeldSelect,
  KeyScope,
  MenuEntry,
  Presence,
  PropRow,
  PropSheet,
  Sheets,
  Shown,
  ToolboxGroup,
  selectingOf,
} from '../../../../../../core/client/portal/tool/kit';
import type { RefObject } from 'preact';
import type { Command, Item, Sheet, Step } from '../../public';
import type { Caret, Editing } from '../../notation/keys';
import type { Marks } from '../formula';
import type { Origin } from '../sheet';

/** What is selected on a sheet, and what selects. */
export type Selecting = ReturnType<typeof selectingOf>;

/** The document of a sheet as its designer changes it: the text of its file. */
export interface TextBox {
  text: string;
}

/** What is wrong in a file, with the card or step it is in, where it is in one. */
export interface SheetFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly line: number;
  readonly element?: string | undefined;
}

/** A file as it was read: its sheet, whether formulas can be typed in it, and what is wrong in it. */
export interface SheetReading {
  readonly sheet: Sheet;
  readonly writable: boolean;
  readonly findings: readonly SheetFinding[];
}

/** An operation on a sheet, which answers the sheet as it becomes. */
export type Operation = (sheet: Sheet) => Sheet;

/** What an operation of a designer's own entries of a step's menu works with. */
export interface StepMenu {
  readonly sheet: Sheet;
  readonly step: Step;
  /* what is selected, by its keys */
  readonly ids: readonly string[];
  /* where the item a key is of is, or nothing where the key is of a card, a step or a frame */
  readonly itemOf: (key: string | undefined) => ItemPlace | undefined;
  /* why the sheet cannot be changed, or nothing */
  readonly no: string | null;
  /* copies a text, and says what was copied */
  readonly copy: (text: string, said: string) => void;
  /* changes the sheet as one step of Undo, and selects what it is given */
  readonly run: (operation: Operation, keep?: string) => Promise<void>;
}

/** What a designer says of its own sheets. */
export interface SheetForm {
  /* a file read; the many draws of one text ask for it again */
  readonly read: (text: string) => SheetReading;
  /* the text of a file with its sheet changed by an operation, and the text a new file starts with */
  readonly edited: (text: string, operation: Operation) => string;
  readonly newFile: () => string;
  /* what a \ typed completes to */
  readonly commands: () => readonly Command[];
  /* a formula with an entry of the Toolbox put in at its caret, or nothing where it knows no such entry */
  readonly withEntry: (state: Editing, entry: string) => Editing | undefined;
  /* the items an entry of the Toolbox puts in a formula that is not typed in, or nothing where it knows no such entry */
  readonly itemsOfEntry: (entry: string | undefined) => readonly Item[] | undefined;
  /* whether two formulas say the same, so that the one typed in need not be read again */
  readonly same: (one: readonly Item[], other: readonly Item[]) => boolean;
  /* the text a part of a formula is copied as, and the formula a text that is pasted in makes */
  readonly textOf: (items: readonly Item[]) => string;
  readonly itemsOf: (text: string) => readonly Item[];
  /* the ways to work beside the entries of the Toolbox */
  readonly ways: readonly ToolboxGroup[];
  /* what a card can be shown as beside its notation */
  readonly views: ReadonlyArray<{ readonly id: string; readonly label: string; readonly icon: string }>;
  /* its own entries of the menu of a step: how it is copied, and what only this form can do */
  readonly entries: (menu: StepMenu) => readonly MenuEntry[];
  /* what the Properties say of its formulas */
  readonly properties: FormulaProperties;
}

/** What the Properties say of a step and of an item of its formula, which each form writes in its own words. */
export interface FormulaProperties {
  /* a step in a line of text, or nothing where it holds none; and what one that holds none is called */
  readonly textOf: (step: Step) => string | undefined;
  readonly untitled: string;
  /* the rows of a step, which change the sheet by run */
  readonly rows: (step: Step, run: (operation: Operation) => void, locked: boolean) => PropRow[];
  /* the sheet of an item of a formula */
  readonly itemSheet: (sheet: Sheet, part: ItemPlace, sheets: Sheets<TextBox>) => PropSheet | null;
}

/** Where an item of a formula is: its step, the path to its row and its place there. */
export interface ItemPlace {
  readonly step: string;
  readonly path: string;
  readonly at: number;
}

/** What changing a sheet takes of the page. */
export type SheetChange = Pick<Shown<TextBox>, 'host' | 'item' | 'change'>;

/** What a sheet asks of a collaboration, for the document it shows (spec 102). */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}

/** The props the template of a sheet is drawn with. */
export type SheetShown = Shown<TextBox> & { together?: Together; groups: readonly ToolboxGroup[] };

/** The formula being typed in, by the step it is of; dirty while it holds what the file does not yet. */
export interface Typing {
  readonly step: string;
  readonly state: Editing;
  readonly dirty: boolean;
}

/** The sizes of the cards as they were drawn, by their ids. */
export type Sizes = ReadonlyMap<string, { width: number; height: number }>;

/** What is dragged, and how far. */
export interface Moving {
  readonly ids: readonly string[];
  readonly dx: number;
  readonly dy: number;
}

/** One drawing of a sheet, as each of its parts works with it. What changes while it is on the page is in its refs. */
export interface Drawing {
  readonly form: SheetForm;
  readonly shown: SheetShown;
  readonly sheet: Sheet;
  /* why the sheet cannot be changed, or nothing; and whether formulas can be typed in it */
  readonly no: string | null;
  readonly writable: boolean;
  /* the way to work that is chosen */
  readonly chosen: string;
  /* where the plane starts */
  readonly origin: Origin;
  readonly selecting: Selecting;
  readonly held: HeldSelect;
  readonly shared: Presence | null;
  readonly plane: RefObject<HTMLDivElement | null>;
  readonly sizes: { current: Sizes };
  readonly typingNow: { current: Typing | null };
  readonly setTyping: (to: Typing | null | ((now: Typing | null) => Typing | null)) => void;
  readonly rest: { current: ReturnType<typeof setTimeout> | undefined };
  readonly move: (to: Moving | null) => void;
  readonly setOpen: (to: (now: ReadonlySet<string>) => ReadonlySet<string>) => void;
  readonly views: ReadonlyMap<string, string>;
  readonly setViews: (to: (now: ReadonlyMap<string, string>) => ReadonlyMap<string, string>) => void;
}

/** What the template of a sheet is drawn with; stop is 0 while there is no document. */
export type DrawnSheet =
  | { stop: 0 }
  | {
      stop: 1;
      sheet: Sheet;
      labels: Map<string, string>;
      origin: Origin & { width: number; height: number };
      empty: boolean;
      selecting: Selecting;
      typing: Typing | null;
      shared: Presence | null;
      others: readonly Collaborator[];
      held: HeldSelect;
      plane: RefObject<HTMLDivElement | null>;
      press: (id: string, event: PointerEvent, caret?: Caret) => void;
      doubled: (id: string, event: MouseEvent) => void;
      clicked: (event: PointerEvent) => void;
      keys: KeyScope;
      menu: (event: MouseEvent) => void;
      pointed: (event: PointerEvent) => void;
      away: () => void;
      looked: () => void;
      unfollow: (event: PointerEvent) => void;
      boxOf: (key: string) => { x: number; y: number; width: number; height: number } | undefined;
      marksOf: (step: Step) => Marks;
      /* what a card is shown as: 'notation', or one of the views of the form */
      viewOf: (card: string) => string;
      adding: boolean;
      moving: boolean;
      classOf: (id: string) => string | undefined;
      titleOf: (id: string) => string | undefined;
      measured: (now: Sizes) => void;
      follow: (id: string | null) => void;
      followCard: (card: string) => void;
      band: (elements: readonly string[], adds: boolean) => void;
      unpick: () => void;
    };
