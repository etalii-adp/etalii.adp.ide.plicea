/* Designer: a sheet of mathematics by its meaning, in OpenMath (Peter, 2026-12-19; etalii.adp spec 122). Its cards lie
   on an infinite canvas (library-math's SheetPlane, drawn in opened.tsx), each a chain of steps aligned on their
   relation sign, and its formulas are typed as they are written on paper, with the keys of the MathML designer (spec
   121), and read into what they mean as they are typed (library-math's notation.ts, with the notation of the content
   dictionaries in format/notations.ts):

   - a click in a formula puts the caret there; typing builds it in two dimensions: / makes a fraction of what is before
     it, ^ and _ scripts, ( [ { | fences that close themselves, \ a symbol of the dictionaries by name (\gcd, \forall,
     \int) or a command of the library, a word as sin or sqrt turns into its function, and Tab goes to the next empty
     place;
   - Enter adds the next step of the chain, starting with the relation of the step before; Shift+Enter starts a branch
     from the step; Ctrl+Enter a new card under the card; the arrows and Tab move from step to step at the ends;
     Escape stops typing;
   - with Select, a click on the edge of a card selects it, Shift adds, a frame selects the cards it touches, a drag
     moves what is selected; with Card a click on the plane puts a new card there; Alt+arrows go to the nearest card,
     Ctrl+arrows nudge the cards selected;
   - the Toolbox puts a symbol of a dictionary at the caret, with its empty places; the Properties say what a part of a
     formula means and change what is selected; a right click opens its menu (steps, branches, definitions, frames,
     copies as Popcorn, OpenMath, its JSON, Content MathML and LaTeX, Link, Collaborate), and what is wrong is listed in
     the Problems and underlined.

   Typing in one place is one step of Undo until the caret leaves the step or rests; every change is made in the text
   of the file by splices of its cards (format/sheet.ts), so the file stays OpenMath any other program reads, and two
   people who share it change it together as text (spec 102). */
import type { Origin } from '../../../../libraries/library-math/0.0.1/client/public';
import type { Collaborator, HeldSelect } from '../../../../../core/client/common/tool/kit';
import type { RefObject } from 'preact';
import { h, type VNode } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  addsToSelection,
  follow,
  middleOf,
  onPlane,
  pickedOf,
  SELECT,
  selectingOf,
  showMiddle,
  still,
  take,
  toggled,
  toolBy,
  useHeldSelect,
  wayOfKey,
  type Doing,
  type MenuEntry,
  type Presence,
  type Shown,
  type Tool,
  type ToolboxGroup,
  KEYS,
  pressed as pressedKeys,
  type KeyScope,
} from '../../../../../core/client/common/tool/kit';
import type { OmtBox } from '../document';
import { newEmptyFile } from '../disk/starter';
import { edited, formulaFrom, madeDefinition, putBack, termOfItems } from '../format/edit';
import { contentMathml, omJsonText } from '../format/export';
import { popcornOf } from '../format/popcorn';
import { stepMeaning } from '../format/sheet';
import {
  addBranch,
  addCard,
  addStep,
  besideAll,
  caretRow,
  definitionsOf,
  editingOf,
  folded,
  foldsOf,
  framed,
  inserted,
  labelsOf,
  linearOf,
  moved,
  nameOf,
  pathKey,
  pressed,
  readingOrder,
  removed,
  meaningOf,
  omXml,
  rowAt,
  pathOfKey,
  sameOm,
  unwritten,
  selectedRange,
  stepOf,
  typed,
  unfolded,
  usesOf,
  withCardMarks,
  withFormula,
  withFrame,
  type Caret,
  type Card,
  type Item,
  type Editing,
  type Key,
  type Sheet,
  type Step,
} from '../../../../libraries/library-math/0.0.1/public';
import { extentOf, markKey, type Marks } from '../../../../libraries/library-math/0.0.1/client/public';
import { changeBy, severalOf, sheetOf } from './properties';
import { itemKey, notationsNow, partsOfKey, readOf, saidOf } from './shared';
import { CARD_WAY, commandsOf, itemsOfSymbol, symbolOfEntry, WAYS } from './toolbox';
import { perhaps, present } from '../../../../../core/platform/present';

/* what a sheet asks of a collaboration, for the document it shows (spec 102) */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}

/* the props the template is drawn with */
export type OpenMathShown = Shown<OmtBox> & { together?: Together; groups: readonly ToolboxGroup[] };

/* the formula being typed in, by the step it is of; dirty while it holds what the file does not yet */
interface Typing {
  readonly step: string;
  readonly state: Editing;
  readonly dirty: boolean;
}

/* What the Toolbox does to a sheet while a formula of it is typed in: an entry goes to its caret. The view of each open
   sheet says so here, by its item, while it is drawn. */
const typingIn = new Map<string, (entry: string) => boolean>();

/* the tool, drawn with the components of its template (opened.tsx), which hands them in with the Toolbox's groups */
export const viewWith = ({
  OpenMathSheet,
  toolboxGroups,
}: {
  OpenMathSheet: (props: OpenMathShown) => VNode;
  toolboxGroups: () => readonly ToolboxGroup[];
}): Tool =>
  toolBy(host => {
    const groups = toolboxGroups();
    return host.shell.editor<OmtBox>({
      text: true,
      View: given =>
        h(OpenMathSheet, {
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
      search: 'Search symbols of the content dictionaries',
      /* An entry that is double-clicked or dropped: at the caret of the formula being typed, else at the end of the
         step that is selected alone, else on a new card. */
      add: (box, { entry, at, picked, item }) => {
        if (typingIn.get(item.id)?.(entry)) {
          return picked;
        }
        const symbol = symbolOfEntry(entry);
        try {
          let made: string | undefined;
          const text = editedSheet(box.text, sheet => {
            const one = stepOf(sheet, picked.split(' ')[0]?.split('@')[0] ?? '');
            const items = symbol ? itemsOfSymbol(symbol, notationsNow()) : [];
            if (one && symbol) {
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
  edited(text, sheet => ({ sheet: operation(sheet) }), notationsNow()).text;

/* whether two formulas mean the same, whatever their layout */
const sameMeaning = (one: readonly Item[], other: readonly Item[]): boolean =>
  sameOm(unwritten(meaningOf(one, notationsNow()).om), unwritten(meaningOf(other, notationsNow()).om));

/* the click that follows letting go after a drag is not one on what is under the pointer */
function swallowClick(): void {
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
const keyOf = (event: KeyboardEvent): Key => ({
  key: event.key,
  ...(event.shiftKey ? { shift: true } : {}),
  ...(event.ctrlKey || event.metaKey ? { control: true } : {}),
  ...(event.altKey ? { alt: true } : {}),
});

/* the next free name of a fold: A, B, C … */
const foldName = (sheet: Sheet): string => {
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
const REST = 700;

/* what OpenMathSheet is drawn with (useOpenMathSheet) */
export type DrawnOpenMathSheet =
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
      viewOf: (card: string) => 'notation' | 'popcorn' | 'openmath';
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

/** What MathSheet shows and what its events do, worked out before it is drawn. */
export function useOpenMathSheet({
  host,
  item,
  doc,
  picked,
  pick,
  locked,
  change,
  way,
  choose,
  together,
  groups,
}: OpenMathShown): DrawnOpenMathSheet {
  /* drawn again whenever what the others are doing changed */
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  const shared = together?.presence() ?? null;
  const plane = useRef<HTMLDivElement>(null);
  const [typing, setTyping] = useState<Typing | null>(null);
  const typingNow = useRef<Typing | null>(null);
  typingNow.current = typing;
  const [moving, move] = useState<{ ids: readonly string[]; dx: number; dy: number } | null>(null);
  const [views, setViews] = useState<ReadonlyMap<string, 'popcorn' | 'openmath'>>(new Map());
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const sizes = useRef<ReadonlyMap<string, { width: number; height: number }>>(new Map());
  const rest = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const held = useHeldSelect(() => ({ way: way ?? SELECT, locked, busy: moving !== null, choose: to => choose?.(to) }));
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held });
  const read = doc ? readOf(doc.text) : null;
  /* what is wrong is listed in the Problems while it shows; picking one there selects what it is about */
  const findings = read?.findings ?? [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => ({
        severity: finding.severity,
        message: `${finding.message} (line ${finding.line})`,
        ...(finding.element
          ? {
              select: () => {
                pick(present(finding.element, 'finding.element'));
              },
            }
          : {}),
      })),
    );
  });
  useEffect(
    () => () => {
      host.problems.report(item, []);
    },
    [item.id],
  );
  /* what this page selected, told to the others while the sheet is shared */
  useEffect(() => {
    if (shared) {
      together?.report({ selection: [...selecting.ids] });
    }
  }, [!!shared, picked]);
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    const surface = plane.current?.closest<HTMLElement>('.surf');
    if (followed && surface) {
      showMiddle(surface, item.id, followed);
    }
  }, [followed?.x, followed?.y]);
  /* what was typed is written when the sheet is left */
  useEffect(() => () => void commit(), [item.id]);
  /* a formula typed in takes the Toolbox's entries at its caret */
  useEffect(() => {
    typingIn.set(item.id, entry => {
      const now = typingNow.current;
      const symbol = symbolOfEntry(entry);
      if (!now || !symbol) {
        return false;
      }
      update(inserted(now.state, itemsOfSymbol(symbol, notationsNow())));
      return true;
    });
    return () => void typingIn.delete(item.id);
  }, [item.id]);
  /* while typing, the item selected in the formula is what the Properties show, else its step */
  useEffect(() => {
    if (!typing) {
      return;
    }
    const range = selectedRange(typing.state);
    const at = range && range[1] - range[0] === 1 ? range[0] : undefined;
    const key = at !== undefined ? itemKey(typing.step, pathKey(typing.state.caret.path), at) : typing.step;
    if (key !== picked) {
      pick(key);
    }
  }, [typing?.step, typing?.state.caret, typing?.state.anchor]);
  /* a step that changed elsewhere while it was typed in, and holds nothing new here, shows what it is now; one that
     went stops being typed in */
  useEffect(() => {
    const now = typingNow.current;
    if (!now || now.dirty || !doc) {
      return;
    }
    const there = stepOf(readOf(doc.text).read.sheet, now.step);
    if (!there) {
      typingNow.current = null;
      setTyping(null);
    } else if (!sameMeaning(there.step.formula, now.state.row)) {
      const next = { ...now, state: editingOf(there.step.formula) };
      typingNow.current = next;
      setTyping(next);
    }
  }, [doc?.text]);
  if (!doc || !read) {
    return { stop: 0 as const };
  }

  const sheet: Sheet = read.read.sheet;
  const labels = labelsOf(sheet);
  const shown = moving ? moved(sheet, moving.ids, moving.dx, moving.dy) : sheet;
  const origin = extentOf(sheet, sizes.current);
  const chosen = locked ? SELECT : (way ?? SELECT);
  const no = locked ? 'The sheet cannot be changed.' : null;
  const writable = !locked && !read.read.unreadable;
  const commands = commandsOf(notationsNow());

  /* changes the sheet, as one step of Undo; what it answers is selected */
  const run = (operation: (sheet: Sheet) => Sheet, keep?: string): Promise<void> =>
    locked ? Promise.resolve() : changeBy({ host, item, change }, operation, keep ?? picked);

  /* --------------------------------------------------------------------------------------------- typing */

  /* what was typed in a formula, written into the file as one step of Undo */
  function commit(): Promise<void> {
    clearTimeout(rest.current);
    const now = typingNow.current;
    if (!now?.dirty) {
      return Promise.resolve();
    }
    const done = { ...now, dirty: false };
    typingNow.current = done;
    setTyping(current => (current?.step === now.step ? { ...current, dirty: false } : current));
    return run(sheet => (stepOf(sheet, now.step) ? withFormula(sheet, now.step, now.state.row) : sheet), now.step);
  }
  /* the formula typed in changed: drawn at once, written once it rests */
  function update(state: Editing): void {
    const now = typingNow.current;
    if (!now) {
      return;
    }
    const next = { step: now.step, state, dirty: now.dirty || state.row !== now.state.row };
    typingNow.current = next;
    setTyping(next);
    clearTimeout(rest.current);
    if (next.dirty) {
      rest.current = setTimeout(() => void commit(), REST);
    }
  }
  /* starts typing in a step, at a caret or at its end */
  function begin(step: string, caret?: Caret): void {
    const found = stepOf(sheet, step);
    if (!found || !writable) {
      pick(step);
      return;
    }
    const now = typingNow.current;
    if (now && now.step !== step) {
      void commit();
    }
    const formula = now?.step === step ? now.state.row : found.step.formula;
    const state = editingOf(formula, caret);
    const next = { step, state, dirty: now?.step === step ? now.dirty : false };
    typingNow.current = next;
    setTyping(next);
    if (picked !== step) {
      pick(step);
    }
  }
  /* stops typing; what was typed is written */
  function end(): void {
    void commit();
    typingNow.current = null;
    setTyping(null);
  }
  /* goes on in another step after the caret left one */
  const goTo = (step: string | undefined, atEnd: boolean): void => {
    if (!step) {
      end();
      return;
    }
    begin(step, atEnd ? undefined : { path: [], at: 0 });
  };
  /* the step before or after one, in its card */
  const besideStep = (step: string, by: 1 | -1): string | undefined => {
    const found = stepOf(sheet, step);
    return found?.card.steps[found.at + by]?.id;
  };
  /* Enter: the next step, starting with the relation; Shift+Enter: a branch; Ctrl+Enter: a new card below */
  const newStep = (how: 'step' | 'branch' | 'card'): void => {
    const now = typingNow.current;
    if (!now) {
      return;
    }
    const formula = now.state.row;
    let made: string | undefined;
    void run(sheet => {
      const withNow = stepOf(sheet, now.step) ? withFormula(sheet, now.step, formula) : sheet;
      if (how === 'step') {
        const added = addStep(withNow, { step: now.step });
        made = added.step;
        return added.sheet;
      }
      if (how === 'branch') {
        const added = addBranch(
          withNow,
          now.step,
          sizes.current.get(present(stepOf(withNow, now.step), 'stepOf(withNow, now.step)').card.id)?.width ?? 320,
        );
        made = added.step;
        return added.sheet;
      }
      const card = present(stepOf(withNow, now.step), 'stepOf(withNow, now.step)').card;
      const height = sizes.current.get(card.id)?.height ?? 56 * card.steps.length;
      const added = addCard(withNow, { x: card.x, y: card.y + height + 32 });
      made = added.steps[0];
      return added.sheet;
    }, now.step).then(() => {
      if (!made) {
        return;
      }
      const step = made;
      typingNow.current = { step, state: editingOf([]), dirty: false };
      setTyping(typingNow.current);
      pick(step);
    });
    typingNow.current = { ...now, dirty: false };
    clearTimeout(rest.current);
  };
  /* the keys while a formula is typed in; answers whether it took the press */
  const typingKey = (event: KeyboardEvent): boolean => {
    const now = present(typingNow.current, 'typingNow.current');
    const control = event.ctrlKey || event.metaKey;
    if (event.key === 'Enter' && !event.altKey && now.state.command === undefined) {
      newStep(control ? 'card' : event.shiftKey ? 'branch' : 'step');
      return true;
    }
    if (control && (event.key === 'z' || event.key === 'Z' || event.key === 'y')) {
      if (now.dirty) {
        /* what was typed and not yet written is taken back first */
        const there = stepOf(sheet, now.step);
        typingNow.current = { ...now, state: editingOf(there?.step.formula ?? []), dirty: false };
        setTyping(typingNow.current);
        clearTimeout(rest.current);
        return true;
      }
      end();
      return false;
    }
    if (control && (event.key === 'c' || event.key === 'x')) {
      const range = selectedRange(now.state);
      const row = caretRow(now.state);
      const items = range ? row.slice(range[0], range[1]) : now.state.row;
      void perhaps(navigator.clipboard)?.writeText(popcornOf(meaningOf(items, notationsNow()).om) ?? linearOf(items));
      if (event.key === 'x' && range) {
        const answer = pressed(now.state, { key: 'Backspace' });
        if (answer) {
          update(answer.state);
        }
      }
      return true;
    }
    if (control && event.key === 'v') {
      void perhaps(navigator.clipboard)
        ?.readText()
        .then(
          text => {
            try {
              const current = typingNow.current;
              if (current) {
                update(inserted(current.state, formulaFrom(text, notationsNow())));
              }
            } catch (error) {
              host.problems.failed(item, saidOf(error));
            }
          },
          () => {
            host.problems.failed(item, 'The clipboard could not be read.');
          },
        );
      return true;
    }
    if (!control && !event.altKey && event.key.length === 1) {
      const answer = typed(now.state, event.key, commands);
      update(answer.state);
      if (answer.out) {
        leave(answer.out);
      }
      return true;
    }
    const answer = pressed(now.state, keyOf(event), commands);
    if (!answer) {
      return false;
    }
    if (answer.state !== now.state) {
      update(answer.state);
    }
    if (answer.out) {
      leave(answer.out);
    }
    return true;
  };
  const leave = (out: NonNullable<ReturnType<typeof typed>['out']>): void => {
    const now = typingNow.current;
    if (!now) {
      return;
    }
    if (out === 'done') {
      end();
      pick(now.step);
      return;
    }
    void commit();
    if (out === 'next' || out === 'down') {
      goTo(besideStep(now.step, 1), false);
    } else {
      goTo(besideStep(now.step, -1), true);
    }
  };

  /* --------------------------------------------------------------------------------------------- the pointer */

  const pointOf = (event: { clientX: number; clientY: number }): { x: number; y: number } => {
    const at = onPlane(present(plane.current, 'plane.current'), { x: event.clientX, y: event.clientY });
    return { x: at.x + origin.left, y: at.y + origin.top };
  };
  /* A press on a card, a step or a frame: on a formula it puts the caret there; else it selects, and a drag moves what
     is selected (a step's card). */
  const press = (id: string, event: PointerEvent, caret?: Caret): void => {
    if (event.button) {
      return;
    }
    const step = stepOf(sheet, id);
    if (step && caret && writable) {
      take(event);
      begin(id, caret);
      return;
    }
    take(event);
    const ids = selecting.ids;
    if (addsToSelection(event)) {
      pick(pickedOf(toggled(ids, id)));
      return;
    }
    const target = step ? step.card.id : id;
    const among = ids.includes(target);
    const keys = among ? ids.filter(one => !stepOf(sheet, one)) : [target];
    const holder = event.currentTarget as HTMLElement;
    const zoom = Number(holder.closest<HTMLElement>('[data-zoom]')?.dataset.zoom) || 1;
    let went: [number, number] | null = null;
    if (typingNow.current) {
      end();
    }
    follow(event, holder, {
      move: (dx, dy) => {
        if (locked) {
          return;
        }
        if (!went && still(dx, dy)) {
          return;
        }
        went = [dx / zoom, dy / zoom];
        move({ ids: keys, dx: went[0], dy: went[1] });
      },
      up: () => {
        move(null);
        held.ended();
        if (went) {
          swallowClick();
          const [dx, dy] = went;
          void run(now => moved(now, keys, dx, dy), pickedOf(keys));
          return;
        }
        if (ids.length !== 1 || !ids.includes(id)) {
          pick(id);
        }
      },
      cancel: () => {
        move(null);
      },
    });
  };
  /* a double click: on a fold it opens or closes it; on a card or a step it starts typing at its end */
  const doubled = (id: string, event: MouseEvent): void => {
    const fold = (event.target as Element).closest('[data-fold]')?.getAttribute('data-fold');
    if (fold) {
      setOpen(now => {
        const next = new Set(now);
        if (next.has(fold)) {
          next.delete(fold);
        } else {
          next.add(fold);
        }
        return next;
      });
      return;
    }
    const card = sheet.cards.find(one => one.id === id);
    const step = card ? card.steps.at(-1)?.id : stepOf(sheet, id) ? id : undefined;
    if (step) {
      begin(step);
    }
  };
  /* a click on the empty plane with Card puts a new card there. The press is taken from the surface, which would drag
     the plane along and keep the pointer, so the click is heard where the pointer is let go, if it hardly moved. */
  const clicked = (event: PointerEvent): void => {
    if (event.button !== 0) {
      return;
    }
    if ((event.target as Element).closest('[data-el]')) {
      return;
    }
    if (typingNow.current) {
      end();
    }
    if (locked || chosen !== CARD_WAY || !plane.current) {
      return;
    }
    take(event);
    let went = false;
    follow(event, plane.current, {
      move: (dx, dy) => {
        if (!still(dx, dy)) {
          went = true;
        }
      },
      up: up => {
        if (went) {
          return;
        }
        addCardAt(pointOf(up));
      },
    });
  };
  const addCardAt = (at: { x: number; y: number }): void => {
    let made: string | undefined;
    void run(now => {
      const added = addCard(now, at);
      made = added.steps[0];
      return added.sheet;
    }).then(() => {
      if (!made) {
        return;
      }
      typingNow.current = { step: made, state: editingOf([]), dirty: false };
      setTyping(typingNow.current);
      pick(made);
      choose?.(SELECT);
    });
  };

  /* --------------------------------------------------------------------------------------------- the keys */

  /* the card nearest to one in a direction */
  const nearest = (from: Card, dx: number, dy: number): Card | undefined => {
    let best: Card | undefined;
    let score = Infinity;
    for (const card of sheet.cards) {
      if (card === from) {
        continue;
      }
      const x = card.x - from.x;
      const y = card.y - from.y;
      const along = x * dx + y * dy;
      if (along <= 0) {
        continue;
      }
      const across = Math.abs(x * dy - y * dx);
      const value = along + across * 2;
      if (value < score) {
        score = value;
        best = card;
      }
    }
    return best;
  };
  const ARROWS: Readonly<Record<string, [number, number]>> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };
  const keys: KeyScope = {
    commands: () => (selecting.ids.length && !typingNow.current ? actions(selecting.ids) : []),
    keys: event => {
      if (typingNow.current) {
        return typingKey(event);
      }
      const control = event.ctrlKey || event.metaKey;
      const ids = selecting.ids;
      const one = ids.length === 1 ? present(ids[0], 'ids[0]') : undefined;
      const stepId = one
        ? (partsOfKey(one)?.step ??
          (stepOf(sheet, one) ? one : sheet.cards.find(card => card.id === one)?.steps.at(-1)?.id))
        : undefined;
      if (stepId && writable && (pressedKeys(event, KEYS.open) || pressedKeys(event, KEYS.rename))) {
        begin(stepId);
        return true;
      }
      if (stepId && writable && !control && !event.altKey && event.key.length === 1 && event.key !== ' ') {
        begin(stepId);
        const now = typingNow.current as Typing | null;
        if (now) {
          update(typed(now.state, event.key, commands).state);
        }
        return true;
      }
      const arrow = ARROWS[event.key];
      if (arrow && event.altKey) {
        const from =
          sheet.cards.find(card => card.id === one) ??
          (one ? stepOf(sheet, one)?.card : undefined) ??
          readingOrder(sheet)[0];
        const to = from && (from.id === one || stepOf(sheet, one ?? '') ? nearest(from, arrow[0], arrow[1]) : from);
        if (to) {
          pick(to.id);
        }
        return true;
      }
      if (arrow && control && ids.length && !locked) {
        const by = event.shiftKey ? 1 : 8;
        const cards = ids.filter(
          id => sheet.cards.some(card => card.id === id) || sheet.frames.some(frame => frame.id === id),
        );
        if (cards.length) {
          void run(now => moved(now, cards, arrow[0] * by, arrow[1] * by));
        }
        return true;
      }
      const to = locked ? undefined : wayOfKey(event, [...WAYS, ...groups]);
      if (to) {
        choose?.(to);
        return true;
      }
      if (event.key === 'Escape' && chosen !== SELECT) {
        choose?.(SELECT);
        return true;
      }
      return selecting.key(event);
    },
  };

  /* --------------------------------------------------------------------------------------------- the menus */

  /* the entry Collaborate, where the page offers it */
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  const copy = (text: string, said: string): void =>
    void perhaps(navigator.clipboard)
      ?.writeText(text)
      .then(
        () => {
          host.shell.toast(`Copied ${said}`);
        },
        () => {
          host.problems.failed(item, 'The formula could not be copied to the clipboard.');
        },
      );
  const viewOf = (card: string): 'notation' | 'popcorn' | 'openmath' => views.get(card) ?? 'notation';
  const showAs = (card: string, as: 'notation' | 'popcorn' | 'openmath'): void => {
    setViews(now => {
      const next = new Map(now);
      if (as === 'notation') {
        next.delete(card);
      } else {
        next.set(card, as);
      }
      return next;
    });
  };
  /* the part of a formula selected, by its key, as the items it is */
  const itemsSelected = (ids: readonly string[]): Item[] | undefined => {
    const part = ids.length === 1 ? partsOfKey(present(ids[0], 'ids[0]')) : undefined;
    const there = part ? stepOf(sheet, part.step) : undefined;
    const item = part && there ? rowAt(there.step.formula, pathOfKey(part.path))?.[part.at] : undefined;
    return item ? [item] : undefined;
  };
  /* the next free name of a definition: u, v, w … */
  const definitionName = (now: Sheet): string => {
    const used = new Set(
      now.cards.flatMap(card => card.steps.map(step => stepMeaning(step, notationsNow()).om.id ?? '')),
    );
    for (const letter of 'uvwpqrsgh') {
      if (!used.has(letter)) {
        return letter;
      }
    }
    return `d${used.size}`;
  };
  /* what can be done to what is selected, for its context menu */
  const actions = (ids: readonly string[]): MenuEntry[] => {
    const first = present(ids[0], 'ids[0]');
    const step = stepOf(sheet, partsOfKey(first)?.step ?? first);
    const card = sheet.cards.find(one => one.id === first) ?? step?.card;
    const frame = sheet.frames.find(one => one.id === first);
    const cards = ids.filter(id => sheet.cards.some(one => one.id === id));
    const folds = step ? foldsOf(step.step.formula) : [];
    const entries: MenuEntry[] = [];
    if (step) {
      entries.push(
        {
          label: 'Edit Formula',
          icon: 'edit',
          disabled: no,
          action: () => {
            begin(step.step.id);
          },
        },
        {
          label: 'Add Step Below',
          icon: 'plus',
          disabled: no,
          action: () => {
            addAfter(step.step.id);
          },
        },
        {
          label: 'Branch From Here',
          icon: 'branch',
          disabled: no,
          action: () => {
            branchFrom(step.step.id);
          },
        },
      );
      for (const fold of folds) {
        entries.push({
          label: `Unfold ${fold.name}`,
          icon: 'unfold',
          disabled: no,
          action: () => void run(now => unfolded(now, step.step.id, fold.name)),
        });
      }
      const meaning = stepMeaning(step.step, notationsNow());
      const assigned =
        meaning.om.kind === 'OMA' &&
        meaning.om.id &&
        meaning.om.head.kind === 'OMS' &&
        meaning.om.head.name === 'assignment'
          ? meaning.om.id
          : undefined;
      const selectedItems = itemsSelected(ids);
      const term = selectedItems ? termOfItems(step.step, selectedItems, notationsNow()) : undefined;
      if (term?.length) {
        entries.push({
          label: 'Make Definition',
          icon: 'book',
          disabled: no,
          action: () =>
            void run(
              now => madeDefinition(now, step.step.id, term.join('.'), definitionName(now), notationsNow()).sheet,
              step.step.id,
            ),
        });
      }
      if (assigned) {
        entries.push({
          label: 'Put Definition Back',
          icon: 'unfold',
          disabled: no,
          action: () => void run(now => putBack(now, assigned, notationsNow()), ''),
        });
      }
      const popcorn = popcornOf(meaning.om);
      entries.push('-', {
        label: 'Copy as',
        icon: 'copy',
        submenu: [
          ...(popcorn
            ? [
                {
                  label: 'Popcorn',
                  icon: 'text-label',
                  action: () => {
                    copy(popcorn, popcorn);
                  },
                },
              ]
            : []),
          {
            label: 'OpenMath',
            icon: 'code',
            action: () => {
              copy(omXml(meaning.om), 'the OpenMath');
            },
          },
          {
            label: 'OpenMath JSON',
            icon: 'code',
            action: () => {
              copy(omJsonText(meaning.om), 'the OpenMath JSON');
            },
          },
          {
            label: 'Content MathML',
            icon: 'code',
            action: () => {
              copy(contentMathml(meaning.om), 'the Content MathML');
            },
          },
          {
            label: 'LaTeX',
            icon: 'sigma',
            action: () => {
              copy(linearOf(step.step.formula), linearOf(step.step.formula));
            },
          },
        ],
      });
    }
    if (card) {
      const view = viewOf(card.id);
      entries.push(
        '-',
        {
          label: card.numbered ? 'Not Numbered' : 'Numbered',
          icon: 'list',
          disabled: no,
          action: () => void run(now => withCardMarks(now, card.id, { numbered: !card.numbered })),
        },
        {
          label: card.definition ? 'Not a Definition' : 'Definition',
          icon: 'book',
          disabled: no,
          action: () => void run(now => withCardMarks(now, card.id, { definition: !card.definition })),
        },
        {
          label: 'Show As',
          icon: 'eye',
          submenu: [
            {
              label: 'Notation',
              icon: view === 'notation' ? 'check' : 'sigma',
              action: () => {
                showAs(card.id, 'notation');
              },
            },
            {
              label: 'Popcorn',
              icon: view === 'popcorn' ? 'check' : 'text-label',
              action: () => {
                showAs(card.id, 'popcorn');
              },
            },
            {
              label: 'OpenMath',
              icon: view === 'openmath' ? 'check' : 'code',
              action: () => {
                showAs(card.id, 'openmath');
              },
            },
          ],
        },
      );
    }
    if (cards.length) {
      entries.push({
        label: 'Put in a Frame',
        icon: 'canvas',
        disabled: no,
        action: () => void run(now => framed(now, cards, 'Frame', sizes.current).sheet),
      });
    }
    if (frame) {
      entries.push({
        label: frame.collapsed ? 'Expand Frame' : 'Collapse Frame',
        icon: frame.collapsed ? 'unfold' : 'fold',
        disabled: no,
        action: () => void run(now => withFrame(now, frame.id, { collapsed: !frame.collapsed })),
      });
    }
    const linkable = ids.length === 1 && (step || card || frame) ? first : undefined;
    if (linkable) {
      entries.push('-', host.links.entry(item, step ? step.step.id : linkable, no));
    }
    entries.push(
      '-',
      {
        label: ids.length > 1 ? `Delete ${ids.length} Selected` : 'Delete',
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () =>
          void run(
            now =>
              removed(
                now,
                ids.map(one => partsOfKey(one)?.step ?? one),
              ),
            '',
          ),
      },
      ...offered(),
    );
    return entries;
  };
  /* what can be done while a formula is typed in: fold what is selected, and the steps */
  const typingActions = (): MenuEntry[] => {
    const now = present(typingNow.current, 'typingNow.current');
    const range = selectedRange(now.state);
    return [
      {
        label: 'Fold Selection',
        icon: 'fold',
        disabled: no || (range ? null : 'Select a part of the formula first.'),
        action: () => {
          if (!range) {
            return;
          }
          const path = now.state.caret.path;
          void commit().then(() => {
            end();
            void run(sheet => folded(sheet, now.step, path, range[0], range[1], foldName(sheet)), now.step);
          });
        },
      },
      {
        label: 'Add Step Below',
        icon: 'plus',
        disabled: no,
        action: () => {
          newStep('step');
        },
      },
      {
        label: 'Branch From Here',
        icon: 'branch',
        disabled: no,
        action: () => {
          newStep('branch');
        },
      },
      '-',
      {
        label: 'Stop Typing',
        icon: 'check',
        action: () => {
          end();
        },
      },
      ...offered(),
    ];
  };
  const addAfter = (step: string): void => {
    let made: string | undefined;
    void run(now => {
      const added = addStep(now, { step });
      made = added.step;
      return added.sheet;
    }).then(() => made && begin(made));
  };
  const branchFrom = (step: string): void => {
    let made: string | undefined;
    void run(now => {
      const added = addBranch(now, step, sizes.current.get(stepOf(now, step)?.card.id ?? '')?.width ?? 320);
      made = added.step;
      return added.sheet;
    }).then(() => made && pick(made));
  };
  /* what can be done on the plane beside the cards */
  const everything = (at?: { x: number; y: number }): MenuEntry[] => [
    ...(at
      ? [
          {
            label: 'New Card Here',
            icon: 'plus',
            disabled: no,
            action: () => {
              addCardAt(at);
            },
          },
        ]
      : []),
    {
      label: 'Select All',
      icon: 'select-all',
      disabled: sheet.cards.length ? null : 'There is nothing to select.',
      action: () => {
        pick(pickedOf(sheet.cards.map(card => card.id)));
      },
    },
    ...offered(),
  ];
  /* the context menu of the surface: of what was right-clicked, with what is selected, and otherwise of the plane */
  const menu = (event: MouseEvent): void => {
    if (typingNow.current && (event.target as Element).closest(`[data-step="${typingNow.current.step}"]`)) {
      host.shell.menu(typingActions(), event.clientX, event.clientY);
      return;
    }
    const on = (event.target as Element).closest('[data-el]')?.getAttribute('data-el') ?? undefined;
    if (on && !selecting.on(on)) {
      pick(on);
    }
    const ids = on ? (selecting.on(on) ? selecting.ids : [on]) : [];
    host.shell.menu(
      ids.length ? actions(ids) : everything(plane.current ? pointOf(event) : undefined),
      event.clientX,
      event.clientY,
    );
  };

  /* --------------------------------------------------------------------------------------------- shared */

  /* the pointer of this page, told to the others while the sheet is shared */
  const pointed = (event: PointerEvent): void => {
    if (shared && plane.current) {
      together?.report({ pointer: onPlane(plane.current, { x: event.clientX, y: event.clientY }) });
    }
  };
  const away = (): void => {
    if (shared) {
      together?.report({ pointer: null });
    }
  };
  const looked = (): void => {
    if (!shared) {
      return;
    }
    requestAnimationFrame(() => {
      const surface = plane.current?.closest<HTMLElement>('.surf');
      const view = surface && middleOf(surface);
      if (view) {
        together?.report({ view });
      }
    });
  };
  /* a page that moves its surface itself follows no one */
  const unfollow = (event: PointerEvent): void => {
    if (shared?.following && !(event.target as Element).closest('.co-row')) {
      together?.follow(null);
    }
  };
  /* the box of what another selected, where it shows */
  const boxOf = (key: string): { x: number; y: number; width: number; height: number } | undefined => {
    const element = plane.current?.querySelector(`[data-el="${partsOfKey(key)?.step ?? key}"]`);
    if (!element || !plane.current) {
      return undefined;
    }
    const outer = plane.current.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    const zoom = Number(plane.current.closest<HTMLElement>('[data-zoom]')?.dataset.zoom) || 1;
    return {
      x: (rect.left - outer.left) / zoom,
      y: (rect.top - outer.top) / zoom,
      width: rect.width / zoom,
      height: rect.height / zoom,
    };
  };

  /* --------------------------------------------------------------------------------------------- marks */

  /* the name at the caret, or of the item selected: its definition and its uses are marked */
  const named = ((): string | undefined => {
    if (typing) {
      const row = caretRow(typing.state);
      const before = row[typing.state.caret.at - 1] ?? row[typing.state.caret.at];
      return before ? nameOf(before) : undefined;
    }
    return undefined;
  })();
  const marked = new Map<string, Map<string, string>>();
  if (named) {
    for (const place of definitionsOf(sheet).get(named) ?? []) {
      const marks = marked.get(place.step) ?? new Map<string, string>();
      marks.set(markKey(place.path, place.at), 'mm-defined');
      marked.set(place.step, marks);
    }
    for (const place of usesOf(sheet, named)) {
      const marks = marked.get(place.step) ?? new Map<string, string>();
      marks.set(markKey(place.path, place.at), 'mm-used');
      marked.set(place.step, marks);
    }
  }
  const marksOf = (step: Step): Marks => ({
    open,
    ...(marked.has(step.id) ? { marked: present(marked.get(step.id), 'marked.get(step.id)') } : {}),
  });
  const problems = new Map<string, string>();
  for (const finding of findings) {
    if (finding.element && !problems.has(finding.element) && !finding.message.startsWith('Hint:')) {
      problems.set(finding.element, finding.message);
    }
  }
  /* the items of formulas selected with their keys, marked as selected */
  const pickedItem = selecting.ids.map(partsOfKey).find(Boolean);
  if (pickedItem && !typing) {
    const marks = marked.get(pickedItem.step) ?? new Map<string, string>();
    marks.set(`${pickedItem.path}#${pickedItem.at}`, 'mm-used');
    marked.set(pickedItem.step, marks);
  }

  return {
    stop: 1 as const,
    sheet: shown,
    labels,
    origin,
    empty: !sheet.cards.length,
    selecting,
    typing,
    shared,
    others: shared?.others ?? [],
    held,
    plane,
    press,
    doubled,
    clicked,
    keys,
    menu,
    pointed,
    away,
    looked,
    unfollow,
    boxOf,
    marksOf,
    viewOf,
    adding: chosen === CARD_WAY,
    moving: !!moving,
    classOf: (id: string): string | undefined => (problems.has(id) ? 'mm-problem' : undefined),
    titleOf: (id: string): string | undefined => problems.get(id),
    measured: (now: ReadonlyMap<string, { width: number; height: number }>) => {
      sizes.current = now;
    },
    follow: (id: string | null) => together?.follow(id),
    followCard: (card: string) => {
      pick(card);
    },
    band: (elements: readonly string[], adds: boolean) => {
      selecting.band(
        elements.filter(id => sheet.cards.some(card => card.id === id) || sheet.frames.some(frame => frame.id === id)),
        adds,
      );
    },
    unpick: () => {
      if (typingNow.current) {
        end();
      }
      pick('');
    },
  };
}
