/* The context menus of a sheet: of what is selected, of the formula that is typed in, and of the plane beside the cards. */
import type { Drawing, Typing } from './form';
import { partsOfKey, stepKey } from './names';
import { making, run } from './changing';
import { begin, commit, end, newStep } from './typing';
import { type Point, addCardAt, pointOf } from './pointing';
import { selectedRange } from '../../notation/keys';
import {
  type Card,
  type Frame,
  type Sheet,
  type Step,
  addBranch,
  addStep,
  cardOf,
  folded,
  foldsOf,
  framed,
  removed,
  stepOf,
  unfolded,
  withCardMarks,
  withFrame,
} from '../../public';
import { KEYS, type MenuEntry, pickedOf } from '../../../../../../core/client/portal/tool/kit';
import { perhaps, present } from '../../../../../../core/platform/present';

/* the next free name of a fold: A, B, C … */
const foldName = (sheet: Sheet): string => {
  const taken = new Set(
    sheet.cards.flatMap(card => card.steps.flatMap(step => foldsOf(step.formula).map(fold => fold.name))),
  );
  return 'ABCDEFGHJKLMNPQRSTUVWXYZ'.split('').find(letter => !taken.has(letter)) ?? `F${taken.size + 1}`;
};

/* the entry Collaborate, where the page offers it */
function offered({ shown }: Drawing): MenuEntry[] {
  const entry = shown.together?.offer();
  return entry ? ['-', entry] : [];
}

/* copies a text, and says what was copied */
function copy({ shown: { host, item } }: Drawing, text: string, said: string): void {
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
}

/** What a card is shown as: 'notation', or one of the views of the form. */
export const viewOf = ({ views }: Drawing, card: string): string => views.get(card) ?? 'notation';

/* what can be done to a step: typing in it, adding after it, opening its folds, and what its form offers */
function stepEntries(drawing: Drawing, step: Step, ids: readonly string[]): MenuEntry[] {
  const { form, no, sheet, shown, sizes } = drawing;
  return [
    {
      label: 'Edit Formula',
      icon: 'edit',
      disabled: no,
      action: () => {
        begin(drawing, step.id);
      },
    },
    {
      label: 'Add Step Below',
      icon: 'plus',
      disabled: no,
      action: () =>
        void making(
          drawing,
          now => addStep(now, { step: step.id }),
          made => {
            begin(drawing, made);
          },
        ),
    },
    {
      label: 'Branch From Here',
      icon: 'branch',
      disabled: no,
      action: () =>
        void making(
          drawing,
          now => addBranch(now, step.id, sizes.current.get(stepOf(now, step.id)?.card.id ?? '')?.width ?? 320),
          shown.pick,
        ),
    },
    ...foldsOf(step.formula).map(fold => ({
      label: `Unfold ${fold.name}`,
      icon: 'unfold',
      disabled: no,
      action: () => void run(drawing, now => unfolded(now, step.id, fold.name)),
    })),
    ...form.entries({
      sheet,
      step,
      ids,
      itemOf: key => (key ? partsOfKey(key) : undefined),
      no,
      copy: (text, said) => {
        copy(drawing, text, said);
      },
      run: (operation, keep) => run(drawing, operation, keep),
    }),
  ];
}

/* what can be done to a card: its marks, and what it is shown as */
function cardEntries(drawing: Drawing, card: Card): MenuEntry[] {
  const { form, no, setViews } = drawing;
  const view = viewOf(drawing, card.id);
  const views = [{ id: 'notation', label: 'Notation', icon: 'sigma' }, ...form.views];
  return [
    '-',
    {
      label: card.numbered ? 'Not Numbered' : 'Numbered',
      icon: 'list',
      disabled: no,
      action: () => void run(drawing, now => withCardMarks(now, card.id, { numbered: !card.numbered })),
    },
    {
      label: card.definition ? 'Not a Definition' : 'Definition',
      icon: 'book',
      disabled: no,
      action: () => void run(drawing, now => withCardMarks(now, card.id, { definition: !card.definition })),
    },
    {
      label: 'Show As',
      icon: 'eye',
      submenu: views.map(({ id, label, icon }) => ({
        label,
        icon: view === id ? 'check' : icon,
        action: () => {
          setViews(now => new Map(now).set(card.id, id));
        },
      })),
    },
  ];
}

/* what can be done to a frame, and to the cards that can be put in one */
function frameEntries(drawing: Drawing, cards: readonly string[], frame: Frame | undefined): MenuEntry[] {
  const { no, sizes } = drawing;
  return [
    !!cards.length && {
      label: 'Put in a Frame',
      icon: 'canvas',
      disabled: no,
      action: () => void run(drawing, now => framed(now, cards, 'Frame', sizes.current).sheet),
    },
    !!frame && {
      label: frame.collapsed ? 'Expand Frame' : 'Collapse Frame',
      icon: frame.collapsed ? 'unfold' : 'fold',
      disabled: no,
      action: () => void run(drawing, now => withFrame(now, frame.id, { collapsed: !frame.collapsed })),
    },
  ].filter(entry => !!entry);
}

/* the entry Link, for what is selected alone */
const linkEntries = ({ no, shown: { host, item } }: Drawing, id: string): MenuEntry[] => [
  '-',
  host.links.entry(item, id, no),
];

/** What can be done to what is selected, for its context menu. */
export function actions(drawing: Drawing, ids: readonly string[]): MenuEntry[] {
  const { no, sheet } = drawing;
  const first = present(ids[0], 'ids[0]');
  const step = stepOf(sheet, stepKey(first));
  const card = cardOf(sheet, first) ?? step?.card;
  const frame = sheet.frames.find(one => one.id === first);
  return [
    ...(step ? stepEntries(drawing, step.step, ids) : []),
    ...(card ? cardEntries(drawing, card) : []),
    ...frameEntries(
      drawing,
      ids.filter(id => cardOf(sheet, id)),
      frame,
    ),
    ...(ids.length === 1 && (step ?? card ?? frame) ? linkEntries(drawing, step?.step.id ?? first) : []),
    '-',
    {
      label: ids.length > 1 ? `Delete ${ids.length} Selected` : 'Delete',
      shortcut: KEYS.remove,
      icon: 'trash',
      disabled: no,
      action: () => void run(drawing, now => removed(now, ids.map(stepKey)), ''),
    },
    ...offered(drawing),
  ];
}

/* folds a part of the formula that is typed in, once what was typed is written */
async function foldPart(
  drawing: Drawing,
  { state, step }: Typing,
  [from, to]: readonly [number, number],
): Promise<void> {
  await commit(drawing);
  end(drawing);
  await run(drawing, sheet => folded(sheet, step, state.caret.path, from, to, foldName(sheet)), step);
}

/* what can be done while a formula is typed in: fold what is selected, and the steps */
function typingActions(drawing: Drawing, now: Typing): MenuEntry[] {
  const { no } = drawing;
  const range = selectedRange(now.state);
  return [
    {
      label: 'Fold Selection',
      icon: 'fold',
      disabled: no ?? (range ? null : 'Select a part of the formula first.'),
      action: () => {
        if (range) {
          void foldPart(drawing, now, range);
        }
      },
    },
    {
      label: 'Add Step Below',
      icon: 'plus',
      disabled: no,
      action: () => {
        newStep(drawing, 'step');
      },
    },
    {
      label: 'Branch From Here',
      icon: 'branch',
      disabled: no,
      action: () => {
        newStep(drawing, 'branch');
      },
    },
    '-',
    {
      label: 'Stop Typing',
      icon: 'check',
      action: () => {
        end(drawing);
      },
    },
    ...offered(drawing),
  ];
}

/* what can be done on the plane beside the cards */
function planeEntries(drawing: Drawing, at: Point | undefined): MenuEntry[] {
  const { no, sheet, shown } = drawing;
  const here: MenuEntry[] = at
    ? [
        {
          label: 'New Card Here',
          icon: 'plus',
          disabled: no,
          action: () => {
            addCardAt(drawing, at);
          },
        },
      ]
    : [];
  return [
    ...here,
    {
      label: 'Select All',
      icon: 'select-all',
      disabled: sheet.cards.length ? null : 'There is nothing to select.',
      action: () => {
        shown.pick(pickedOf(sheet.cards.map(card => card.id)));
      },
    },
    ...offered(drawing),
  ];
}

/* what the menu is of where it was asked for: the formula typed in, what was right-clicked with what is selected, or the
   plane */
function entriesAt(drawing: Drawing, event: MouseEvent): MenuEntry[] {
  const { plane, selecting, shown, typingNow } = drawing;
  const target = event.target as Element;
  const now = typingNow.current;
  if (now && target.closest(`[data-step="${now.step}"]`)) {
    return typingActions(drawing, now);
  }
  const on = target.closest('[data-el]')?.getAttribute('data-el');
  if (!on) {
    return planeEntries(drawing, plane.current ? pointOf(drawing, event) : undefined);
  }
  if (selecting.on(on)) {
    return actions(drawing, selecting.ids);
  }
  shown.pick(on);
  return actions(drawing, [on]);
}

/** Shows the context menu of a sheet. */
export function showMenu(drawing: Drawing, event: MouseEvent): void {
  drawing.shown.host.shell.menu(entriesAt(drawing, event), event.clientX, event.clientY);
}
