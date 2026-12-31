/* What a person does to an evaluation in any of its views: saying what a passage does for a target, that targets have no
   connection, how two targets work on each other, and accepting or refusing what the agent proposed. Each is one step of
   undo, however many it changes. */
import { type KeyScope, type MenuEntry, KEYS, canvasKeys } from '../../../../../core/client/portal/tool/kit';
import type { Direction, SdgDocument } from '../document';
import { GOALS, goalOf, targetSaid } from '../format/goals';
import {
  accept,
  openAgain,
  partOf,
  proposedAmong,
  removeElements,
  renamePassage,
  setNoConnection,
  setTension,
  setVerdict,
  whyNotTension,
} from '../format/operations';
import { DIRECTION_NAMES, statesOf } from '../format/weighing';
import { SIGNS, WAYS, whoOf } from './ways';
import { type SdgShown, type SdgState, linkKeyOf } from './use-sdg';
import { DIRECTIONS } from '../disk/values';

export interface SdgEdits {
  /* says what passages do for a target, by the ids of the passages */
  readonly say: (passages: readonly string[], target: string, direction: Direction) => void;
  readonly without: (targets: readonly string[]) => void;
  readonly tie: (a: string, b: string) => void;
  readonly acceptAll: (elements: readonly string[]) => void;
  readonly refuseAll: (elements: readonly string[]) => void;
  readonly removeAll: (elements: readonly string[]) => void;
  readonly typed: (element: string, text: string) => void;
  readonly actions: (element: string) => MenuEntry[];
  readonly everything: () => MenuEntry[];
  /* opens the menu of what is under the pointer, or of the evaluation as a whole */
  readonly menu: (event: MouseEvent, element?: string, more?: readonly MenuEntry[]) => void;
  readonly verdictMenu: (event: MouseEvent, passage: string, target: string) => void;
  readonly keys: KeyScope;
}

/** The elements of the passages, targets and goals a menu or a button is about, as what they stand for in the file. */
export function standsFor(element: string, state: Pick<SdgState, 'sections'>): string[] {
  const part = partOf(element);
  if (part?.what === 's') {
    return (state.sections.byId.get(part.id)?.all ?? []).map(one => `p:${one.id}`);
  }
  if (part?.what === 'g') {
    return (goalOf(Number(part.id))?.targets ?? []).map(one => `t:${one.number}`);
  }
  return [element];
}

const plural = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;

/** What a person does to an evaluation, made for the document as it shows now; more answers the keys a view has besides. */
export function editsOf(shown: SdgShown, state: SdgState, more?: (event: KeyboardEvent) => boolean): SdgEdits {
  const { host, item, locked, change, pick } = shown;
  const { doc, at, no, run, selecting, refuse } = state;
  const by = whoOf(shown);
  const who = { by };
  const change1 = (operation: (doc: SdgDocument) => string): void => {
    refuse(null);
    run(operation);
  };
  const say: SdgEdits['say'] = (passages, target, direction) => {
    change1(d => passages.map(passage => setVerdict(d, passage, target, direction, who)).at(-1) ?? '');
  };
  const without: SdgEdits['without'] = targets => {
    const touched = targets.filter(target => at.byTarget.has(target));
    const [one] = touched;
    if (one && touched.length === targets.length) {
      refuse(
        targets.length === 1
          ? `A passage touches ${targetSaid(one)}. Delete its verdicts first.`
          : 'Passages touch all of these targets.',
      );
      return;
    }
    change1(d => {
      setNoConnection(d, targets, who);
      return targets.length === 1 ? `t:${targets[0]}` : '';
    });
  };
  const tie: SdgEdits['tie'] = (a, b) => {
    const why = doc && whyNotTension(doc, a, b);
    if (why) {
      refuse(why);
      return;
    }
    change1(d => setTension(d, [a, b], who));
  };
  const keepsPicked = (operation: (d: SdgDocument) => void): void => {
    if (!locked) {
      void change(operation);
    }
  };
  const acceptAll: SdgEdits['acceptAll'] = elements => {
    keepsPicked(d => {
      accept(d, proposedAmong(d, elements), by);
    });
  };
  const refuseAll: SdgEdits['refuseAll'] = elements => {
    keepsPicked(d => {
      removeElements(d, proposedAmong(d, elements));
    });
  };
  const removeAll: SdgEdits['removeAll'] = elements => {
    change1(d => {
      removeElements(d, elements);
      return '';
    });
  };
  const typed: SdgEdits['typed'] = (element, text) => {
    state.renamingNow.current = null;
    state.rename(null);
    keepsPicked(d => {
      renamePassage(d, element, text);
    });
  };

  const entry = (
    label: string,
    icon: string,
    action: () => void,
    more: Partial<MenuEntry & object> = {},
  ): MenuEntry => ({
    label,
    icon,
    disabled: no,
    action,
    ...more,
  });
  /* what the agent proposed among elements, to accept or refuse all at once */
  const proposals = (elements: readonly string[]): MenuEntry[] => {
    const found = doc ? proposedAmong(doc, elements).length : 0;
    return found
      ? [
          entry(`Accept ${found} Proposed`, 'check', () => {
            acceptAll(elements);
          }),
          entry(`Refuse ${found} Proposed`, 'x', () => {
            refuseAll(elements);
          }),
          '-',
        ]
      : [];
  };
  const removal = (label: string, elements: readonly string[], sub?: string): MenuEntry =>
    entry(
      label,
      'trash',
      () => {
        removeAll(elements);
      },
      { shortcut: KEYS.remove, sub },
    );
  const ofPassage = (id: string, element: string): MenuEntry[] => {
    const going = at.byPassage.get(id)?.length ?? 0;
    return [
      {
        label: 'Rename',
        shortcut: KEYS.rename,
        disabled: no,
        action: () => {
          state.rename(element);
        },
      },
      host.links.entry(item, id, no),
      {
        label: 'Show In',
        icon: 'eye',
        submenu: (['mapping', 'document', 'ring'] as const).map(view => ({
          label: { mapping: 'Mapping', document: 'Document', ring: 'Ring' }[view],
          disabled: shown.shows === view,
          action: () => {
            host.shell.openDoc(item, view);
          },
        })),
      },
      '-',
      removal(
        'Delete',
        [element],
        going ? `With its ${plural(going, 'verdict')}; the document stays as it is` : 'The document stays as it is',
      ),
    ];
  };
  const ofTarget = (number: string, element: string): MenuEntry[] => {
    const [first] = doc ? statesOf(number, at) : [];
    return [
      host.links.entry(item, linkKeyOf(doc ?? NOTHING, element) ?? '', no),
      ...(first === 'open'
        ? [
            entry('No Connection', 'x', () => {
              without([number]);
            }),
          ]
        : []),
      ...(first === 'none'
        ? [
            entry('Not Weighed After All', 'eye', () => {
              change1(d => {
                openAgain(d, [number]);
                return element;
              });
            }),
          ]
        : []),
    ];
  };
  const ofGoal = (goal: number): MenuEntry[] => {
    const left = (GOALS[goal - 1]?.targets ?? []).filter(one => statesOf(one.number, at)[0] === 'open');
    return [
      {
        label: state.look.goal === goal ? 'Close Goal' : 'Open Goal',
        icon: 'chev',
        action: () => {
          state.setLook({ goal: state.look.goal === goal ? 0 : goal });
        },
      },
      ...(left.length
        ? [
            entry(`No Connection for the ${left.length} Left`, 'x', () => {
              without(left.map(one => one.number));
            }),
          ]
        : []),
    ];
  };
  const actions: SdgEdits['actions'] = element => {
    const part = partOf(element);
    if (!part || !doc) {
      return [];
    }
    if (selecting.ids.length > 1 && selecting.on(element)) {
      return [...proposals(selecting.ids), removal(`Delete ${selecting.ids.length} Selected`, selecting.ids)];
    }
    const own = {
      p: () => ofPassage(part.id, element),
      t: () => ofTarget(part.id, element),
      g: () => ofGoal(Number(part.id)),
      s: () => [],
      v: () => [removal('Delete', [element])],
      x: () => [removal('Delete', [element])],
    }[part.what]();
    return [...proposals(standsFor(element, state)), ...own];
  };
  const everything = (): MenuEntry[] => {
    const all = doc?.passages.map(one => `p:${one.id}`) ?? [];
    return [
      ...proposals([...all, ...GOALS.flatMap(goal => goal.targets.map(one => `t:${one.number}`))]),
      {
        label: 'Choose Another Document',
        icon: 'doc',
        disabled: no,
        action: () => {
          state.ask(true);
        },
      },
      ...(shown.shows === 'ring' ? state.noteEntries() : []),
      ...state.offered(),
    ];
  };
  const menu: SdgEdits['menu'] = (event, element, more = []) => {
    event.preventDefault();
    if (element && !selecting.on(element)) {
      pick(element);
    }
    const own = element ? actions(element) : [];
    host.shell.menu(
      [...more, ...own, ...(own.length ? (['-'] as const) : []), ...everything()],
      event.clientX,
      event.clientY,
    );
  };
  const verdictMenu: SdgEdits['verdictMenu'] = (event, passage, target) => {
    host.shell.menu(
      [
        { heading: targetSaid(target) },
        ...DIRECTIONS.map(direction =>
          entry(DIRECTION_NAMES[direction], SIGNS[direction].icon, () => {
            say([passage], target, direction);
          }),
        ),
      ],
      event.clientX,
      event.clientY,
    );
  };
  const keys = canvasKeys({
    selecting,
    actions,
    renaming: state.renaming,
    ways: WAYS,
    locked,
    choose: shown.choose,
    ...(more ? { more } : {}),
  });
  return { say, without, tie, acceptAll, refuseAll, removeAll, typed, actions, everything, menu, verdictMenu, keys };
}
const NOTHING: SdgDocument = {
  document: '',
  passages: [],
  verdicts: [],
  noConnection: [],
  linkedTargets: [],
  tensions: [],
};
