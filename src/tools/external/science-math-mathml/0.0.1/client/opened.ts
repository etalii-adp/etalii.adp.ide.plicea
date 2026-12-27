/* Designer: a sheet of mathematics in MathML (Peter, 2026-12-19; etalii.adp spec 121). Its cards lie on an infinite
   canvas (library-math's SheetPlane, drawn in opened.tsx), each a chain of steps aligned on their relation sign, and
   its formulas are typed as they are written on paper, after the editors mathematicians use (MathQuill, MathLive,
   Word's UnicodeMath, LyX, TeXmacs; research R2, R3 in etalii.adp spec 121):

   - a click in a formula puts the caret there; typing builds it in two dimensions: / makes a fraction of what is before
     it, ^ and _ scripts, ( [ { | fences that close themselves, \ a command by name (\alpha, \sum, \matrix), a word
     as sin or sqrt turns into its function, <= != -> into their signs, and Tab goes to the next empty place
     (library-math's keys.ts);
   - Enter adds the next step of the chain, starting with the relation of the step before; Shift+Enter starts a branch
     from the step; Ctrl+Enter a new card under the card; the arrows and Tab move from step to step at the ends;
     Escape stops typing;
   - with Select, a click on the edge of a card selects it, Shift adds, a frame selects the cards it touches, a drag
     moves what is selected; with Card a click on the plane puts a new card there; Alt+arrows go to the nearest card,
     Ctrl+arrows nudge the cards selected;
   - the Toolbox puts a template or a sign at the caret, the Properties change what is selected, a right click opens
     its menu (steps, branches, labels, definitions, frames, folds, copies as LaTeX and MathML, Link, Collaborate), and
     what is wrong is listed in the Problems and underlined.

   Typing in one place is one step of Undo until the caret leaves the step or rests; every change is made in the text
   of the file by splices of the rows of its cards (format/write.ts), so the file stays MathML any other program reads,
   and two people who share it change it together as text (spec 102). */
import {
  type Collaborator,
  type Doing,
  type HeldSelect,
  type KeyScope,
  type MenuEntry,
  type Presence,
  type Shown,
  type Tool,
  type ToolboxGroup,
  toolBy,
} from '../../../../../core/client/common/tool/kit';
import type { MmlBox } from '../document';
import {
  type COMMANDS,
  type Caret,
  type Editing,
  type Key,
  type Sheet,
  type Step,
  addCard,
  besideAll,
  editingOf,
  foldsOf,
  made,
  removed,
  stepOf,
  withFormula,
} from '../../../../libraries/library-math/0.0.1/public';
import { type RefObject, type VNode, h } from 'preact';
import { newEmptyFile } from '../disk/starter';
import { WAYS, commandOfEntry } from './toolbox';
import { partsOfKey, readOf, saidOf } from './shared';
import { severalOf, sheetOf } from './properties';
import { edited } from '../format/edit';
import type { Marks, Origin } from '../../../../libraries/library-math/0.0.1/client/public';

/* what a sheet asks of a collaboration, for the document it shows (spec 102) */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}

/* the props the template is drawn with */
export type MathShown = Shown<MmlBox> & { together?: Together; groups: readonly ToolboxGroup[] };

/* the formula being typed in, by the step it is of; dirty while it holds what the file does not yet */
export interface Typing {
  readonly step: string;
  readonly state: Editing;
  readonly dirty: boolean;
}

/* What the Toolbox does to a sheet while a formula of it is typed in: an entry goes to its caret. The view of each open
   sheet says so here, by its item, while it is drawn. */
export const typingIn = new Map<string, (entry: string) => boolean>();

/* the tool, drawn with the components of its template (opened.tsx), which hands them in with the Toolbox's groups */
export const viewWith = ({
  MathSheet,
  toolboxGroups,
}: {
  MathSheet: (props: MathShown) => VNode;
  toolboxGroups: () => readonly ToolboxGroup[];
}): Tool =>
  toolBy(host => {
    const groups = toolboxGroups();
    return host.shell.editor<MmlBox>({
      text: true,
      View: given =>
        h(MathSheet, {
          ...given,
          groups,
          together: {
            offer: () => host.collaboration.offer(given.item),
            presence: () => host.collaboration.presence(given.item),
            watch: changed => host.collaboration.watch(given.item, changed),
            report: what => {
              host.collaboration.report(given.item, what);
            },
            follow: id => {
              host.collaboration.follow(given.item, id);
            },
          },
        }) as VNode,
      empty: () => ({ text: newEmptyFile() }),
      onto: 'the sheet',
      ways: WAYS,
      offers: groups,
      search: 'Search templates and signs',
      /* An entry that is double-clicked or dropped: at the caret of the formula being typed, else at the end of the
         step that is selected alone, else on a new card. */
      add: (box, { entry, at, picked, item }) => {
        if (typingIn.get(item.id)?.(entry)) {
          return picked;
        }
        const command = commandOfEntry(entry);
        try {
          let made: string | undefined;
          const text = editedSheet(box.text, sheet => {
            const one = stepOf(sheet, picked.split(' ')[0]?.split('@')[0] ?? '');
            const items = command ? commandItems(command) : [];
            if (one && command) {
              made = one.step.id;
              return withFormula(sheet, one.step.id, [...one.step.formula, ...items]);
            }
            const place = at ? { x: at.x, y: at.y } : besideAll(sheet);
            const added = addCard(sheet, place, [items]);
            made = added.steps[0];
            return added.sheet;
          });
          box.text = text;
          return made ?? picked;
        } catch (error) {
          host.problems.failed(item, saidOf(error));
          return picked;
        }
      },
      selection: {
        all: doc => readOf(doc.text).read.sheet.cards.map(card => card.id),
        remove: (box, elements) => {
          box.text = editedSheet(box.text, sheet =>
            removed(
              sheet,
              elements.map(one => partsOfKey(one)?.step ?? one),
            ),
          );
        },
        several: severalOf,
      },
      sheet: sheetOf,
    });
  });

/* the text of a file with its sheet changed */
const editedSheet = (text: string, operation: (sheet: Sheet) => Sheet): string =>
  edited(text, sheet => ({ sheet: operation(sheet) })).text;

/* the items a command of the Toolbox puts in a formula that is not being typed in */
const commandItems = (command: (typeof COMMANDS)[number]) => made(editingOf([]), command).row;

/* the click that follows letting go after a drag is not one on what is under the pointer */
export function swallowClick(): void {
  const swallow = (event: Event): void => {
    event.stopPropagation();
    event.preventDefault();
  };
  addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => {
    removeEventListener('click', swallow, true);
  }, 0);
}

/* a key press as the keys of a formula read it */
export const keyOf = (event: KeyboardEvent): Key => ({
  key: event.key,
  ...(event.shiftKey ? { shift: true } : {}),
  ...(event.ctrlKey || event.metaKey ? { control: true } : {}),
  ...(event.altKey ? { alt: true } : {}),
});

/* the next free name of a fold: A, B, C … */
export const foldName = (sheet: Sheet): string => {
  const taken = new Set(
    sheet.cards.flatMap(card => card.steps.flatMap(step => foldsOf(step.formula).map(fold => fold.name))),
  );
  for (const letter of 'ABCDEFGHJKLMNPQRSTUVWXYZ') {
    if (!taken.has(letter)) {
      return letter;
    }
  }
  return `F${taken.size + 1}`;
};

/* how long a formula rests before what was typed is written, as one step of Undo */
export const REST = 700;

/* what MathSheet is drawn with (useMathSheet) */
export type DrawnMathSheet =
  | {
      stop: 0;
    }
  | {
      stop: 1;
      sheet: Sheet;
      labels: Map<string, string>;
      origin: Origin & { width: number; height: number };
      empty: boolean;
      selecting: {
        ids: readonly string[];
        on: (element: string) => boolean;
        press: (element: string) => (event: PointerEvent) => void;
        band: (elements: readonly string[], adds: boolean) => void;
        key: (event: KeyboardEvent) => boolean;
      };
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
      viewOf: (card: string) => 'linear' | 'tree' | 'notation';
      adding: boolean;
      moving: boolean;
      classOf: (id: string) => string | undefined;
      titleOf: (id: string) => string | undefined;
      measured: (now: ReadonlyMap<string, { width: number; height: number }>) => void;
      follow: (id: string | null) => void;
      followCard: (card: string) => void;
      band: (elements: readonly string[], adds: boolean) => void;
      unpick: () => void;
    };
