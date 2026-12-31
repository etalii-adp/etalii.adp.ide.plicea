/* What a person does with a causal loop diagram, by its menus and its keys. */
import {
  type Change,
  type DeepReadonly,
  type Item,
  KEYS,
  type KeyScope,
  type MenuEntry,
  type ToolHost,
  canvasKeys,
} from '../../../../../../core/client/portal/tool/kit';
import { cycleKey, cycleName, idsOfCycle, loopState } from '../../format/loops';
import {
  flipCurve,
  invertLink,
  invertSign,
  removeElements,
  removeLoop,
  removeVariable,
  setLoopCycle,
  unturnable,
} from '../../format/operations';
import { nth } from '../../../../../../core/platform/present';
import { WAYS } from '../opened';
import type { CausalLoopDocument } from '../../document';
import type { CausalLayoutParts } from './causal-layout';
import type { CausalState } from './causal-state';

/** What the other parts of the page take from here. */
export interface CausalOperations {
  readonly pulledArrows: number[];
  readonly actions: (element: string) => MenuEntry[];
  readonly typed: (element: string, text: string) => void;
  readonly keys: KeyScope;
}

/* what it is handed */
interface CausalOperationsGiven {
  readonly host: ToolHost;
  readonly item: Item;
  readonly locked: boolean;
  readonly change: Change<CausalLoopDocument>;
  readonly choose: ((way: string) => void) | undefined;
  readonly doc: DeepReadonly<CausalLoopDocument>;
}

/** What a person does with a causal loop diagram, by its menus and its keys. */
export function makeCausalOperations(
  { host, item, locked, change, choose, doc }: CausalOperationsGiven,
  { cycles, causes }: CausalLayoutParts,
  { no, run, pulling, selecting, offered, rename, renamingNow, renaming }: CausalState,
): CausalOperations {
  const runsThrough = (at: number): MenuEntry[] => {
    const now = cycleKey(doc.loops[at]?.members ?? []);
    if (!cycles.length) {
      return [{ label: 'The arrows make no loop yet', disabled: true }];
    }
    return [
      ...cycles.map(cycle => ({
        label: cycleName(doc, cycle),
        checked: !!now && cycleKey(idsOfCycle(doc, cycle) ?? []) === now,
        disabled: no,
        action: () => {
          run(d => setLoopCycle(d, at, cycle));
        },
      })),
      '-',
      {
        label: 'None',
        checked: !now,
        disabled: no,
        action: () => {
          run(d => setLoopCycle(d, at, null));
        },
      },
    ];
  };
  /* the dashed lines from the mark of the loop that is held down to the middle of each arrow it runs through */
  const pulled = pulling !== null && doc.loops[pulling] ? loopState(doc, pulling) : null;
  const pulledArrows = pulled ? [...(pulled.links ?? []), ...pulled.against] : [];
  /* what can be done to a variable, a loop or an arrow, for its context menu; to several that are selected, Delete */
  const actions = (element: string): MenuEntry[] => {
    const [what, place] = element.split('.');
    const at = Number(place);
    if (selecting.ids.length > 1 && selecting.on(element)) {
      const all = selecting.ids;
      return [
        {
          label: `Delete ${all.length} selected`,
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => removeElements(d, all));
          },
        },
        ...offered(),
      ];
    }
    if (what === 'l') {
      const link = doc.links[at];
      if (!link) {
        return [];
      }
      return [
        {
          label: 'Raises It (+)',
          checked: link.sign === '+',
          disabled: no,
          action: () => {
            run(d => {
              nth(d.links, at).sign = '+';
              return element;
            });
          },
        },
        {
          label: 'Lowers It (−)',
          checked: link.sign === '-',
          disabled: no,
          action: () => {
            run(d => {
              nth(d.links, at).sign = '-';
              return element;
            });
          },
        },
        {
          label: 'Comes Late',
          checked: !!link.delay,
          disabled: no,
          action: () => {
            run(d => {
              nth(d.links, at).delay = !nth(d.links, at).delay || undefined;
              return element;
            });
          },
        },
        {
          label: 'Flip Curve',
          icon: 'line-curve',
          checked: !!link.flipped,
          disabled: no,
          action: () => {
            run(d => flipCurve(d, at));
          },
        },
        {
          label: 'Invert Direction',
          icon: 'relation',
          disabled: no ?? unturnable(doc, at),
          action: () => {
            run(d => invertLink(d, at));
          },
        },
        {
          label: 'Invert Polarity',
          disabled: no,
          action: () => {
            run(d => invertSign(d, at));
          },
        },
        '-',
        {
          label: 'Delete',
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => removeElements(d, [element]));
          },
        },
        ...offered(),
      ];
    }
    if (what === 'o') {
      const loop = doc.loops[at];
      if (!loop) {
        return [];
      }
      return [
        {
          label: 'Rename',
          shortcut: KEYS.rename,
          disabled: no,
          action: () => {
            rename(element);
          },
        },
        {
          label: 'Type',
          submenu: (['R', 'B'] as const).map(type => ({
            label: type === 'R' ? 'Reinforcing' : 'Balancing',
            checked: loop.type === type,
            disabled: no,
            action: () => {
              run(d => {
                nth(d.loops, at).type = type;
                return element;
              });
            },
          })),
        },
        { label: 'Runs Through', submenu: runsThrough(at) },
        /* linked with an item of another document (ide-links): by its id, or by its place where it has none yet */
        host.links.entry(item, loop.id ?? `@o.${at}`, no),
        '-',
        {
          label: 'Delete',
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => removeLoop(d, at));
          },
        },
        ...offered(),
      ];
    }
    if (!doc.variables[at]) {
      return [];
    }
    return [
      {
        label: 'Rename',
        shortcut: KEYS.rename,
        disabled: no,
        action: () => {
          rename(element);
        },
      },
      doc.variables.length > 1 && { label: 'Causes', submenu: causes(at) },
      host.links.entry(item, doc.variables[at].id ?? `@v.${at}`, no),
      '-',
      {
        label: 'Delete',
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => {
          run(d => removeVariable(d, at));
        },
      },
      ...offered(),
    ];
  };
  /* the name typed in place is the element's name */
  const typed = (element: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const [what, place] = element.split('.');
    const at = Number(place);
    const list = what === 'o' ? doc.loops : doc.variables;
    const was = list[at]?.name;
    const name = text.trim() || (what === 'o' ? 'Loop' : 'Variable');
    if (locked || was === undefined || name === was) {
      return;
    }
    void change(d => void (nth<{ name: string }>(what === 'o' ? d.loops : d.variables, at).name = name));
  };
  /* the keys of the diagram, as every canvas has them (keys.ts) */
  const keys = canvasKeys({ selecting, actions, renaming, ways: WAYS, locked, choose });
  return { pulledArrows, actions, typed, keys };
}
