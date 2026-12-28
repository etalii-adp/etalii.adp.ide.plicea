/* What a person does with the nodes and flows of a Sankey diagram, and the names typed in place. */
import { KEYS, type MenuEntry } from '../../../../../../core/client/portal/tool/kit';
import {
  addFlow,
  addNode,
  labelOf,
  moveAmong,
  removalSaid,
  removeElements,
  stepValue,
  whyNotAmong,
  whyNotFlow,
  whyNotLess,
} from '../operations';
import { setColour } from '../diagram-group';
import { nth } from '../../../../../../core/platform/present';
import { type Laid, laidOut } from '../arranging/layout';
import { relabel } from '../arranging/thickness-and-findings';
import type { SankeyShown } from '../opened';
import type { SankeyState } from './sankey-state';

/** The operations on the diagram, and what it is laid out as. */
export interface SankeyOperations {
  readonly actions: (element: string) => MenuEntry[];
  readonly laid: Laid | null;
  readonly typedIn: (element: string, text: string) => void;
  readonly stopTyping: () => void;
}

/* what it is handed */
type SankeyOperationsGiven = Pick<SankeyShown, 'doc' | 'host' | 'item' | 'locked' | 'change'>;

/** What a person does with the nodes and flows of a Sankey diagram, and the names typed in place. */
export function makeSankeyOperations(
  { doc, host, item, locked, change }: SankeyOperationsGiven,
  { selecting, no, run, offered, coloursMenu, rename, renamingNow }: SankeyState,
): SankeyOperations {
  /* what can be done to a node or a flow, for its context menu; to several that are selected, Delete */
  const actions = (element: string): MenuEntry[] => {
    if (!doc) {
      return [];
    }
    const [what, place] = element.split('.');
    const at = Number(place);
    if (selecting.ids.length > 1 && selecting.on(element)) {
      const all = selecting.ids;
      return [
        {
          label: `Delete ${all.length} Selected`,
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
    if (what === 'f') {
      const flow = doc.flows[at];
      if (!flow) {
        return [];
      }
      return [
        {
          label: 'Increase Value',
          shortcut: KEYS.increase,
          icon: 'plus',
          disabled: no,
          action: () => {
            run(d => stepValue(d, at, 1));
          },
        },
        {
          label: 'Decrease Value',
          shortcut: KEYS.decrease,
          icon: 'minus',
          disabled: no ?? whyNotLess(doc, at),
          action: () => {
            run(d => stepValue(d, at, -1));
          },
        },
        {
          label: 'Colour',
          icon: 'brush',
          disabled: no,
          submenu: coloursMenu(flow.color, (d, colour) => {
            setColour(nth(d.flows, at), colour);
          }),
        },
        {
          label: 'Turn Round',
          icon: 'relation',
          disabled:
            no ?? whyNotFlow({ ...doc, flows: doc.flows.filter((_, place) => place !== at) }, flow.to, flow.from),
          action: () => {
            run(d => {
              const one = nth(d.flows, at);
              [one.from, one.to] = [one.to, one.from];
              return element;
            });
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
    const node = doc.nodes[at];
    if (!node) {
      return [];
    }
    const columns = Math.max(1, ...laidOut(doc).bars.map(bar => bar.column + 1)) + 1;
    return [
      {
        label: 'Rename',
        shortcut: KEYS.rename,
        disabled: no,
        action: () => {
          rename(element);
        },
      },
      /* linked with an item of another document (ide-links), by its id */
      host.links.entry(item, node.id, no),
      '-',
      {
        label: 'Add Flow To',
        icon: 'relation',
        disabled: no,
        submenu: doc.nodes.flatMap((other, place) =>
          place === at || !other.id
            ? []
            : [
                {
                  label: labelOf(other),
                  disabled: whyNotFlow(doc, node.id, other.id),
                  action: () => {
                    run(d => addFlow(d, at, place));
                  },
                },
              ],
        ),
      },
      {
        label: 'Add Node After It',
        icon: 'plus',
        shortcut: KEYS.addSibling,
        disabled: no,
        action: () => {
          run(d => addNode(d, undefined, nth(d.nodes, at).column, at + 1), true);
        },
      },
      {
        label: 'Colour',
        icon: 'brush',
        disabled: no,
        submenu: coloursMenu(node.color, (d, colour) => {
          setColour(nth(d.nodes, at), colour);
        }),
      },
      {
        label: 'Column',
        disabled: no,
        submenu: [
          {
            label: 'Placed by Its Flows',
            checked: node.column === undefined,
            action: () => {
              run(d => {
                delete nth(d.nodes, at).column;
                return element;
              });
            },
          },
          '-',
          ...Array.from({ length: columns }, (_, i) => ({
            label: `Column ${i + 1}`,
            checked: node.column === i + 1,
            action: () => {
              run(d => {
                nth(d.nodes, at).column = i + 1;
                return element;
              });
            },
          })),
        ],
      },
      '-',
      {
        label: 'Move Up',
        shortcut: KEYS.moveUp,
        disabled: no ?? whyNotAmong(doc, at, -1),
        action: () => {
          run(d => moveAmong(d, at, -1));
        },
      },
      {
        label: 'Move Down',
        shortcut: KEYS.moveDown,
        disabled: no ?? whyNotAmong(doc, at, 1),
        action: () => {
          run(d => moveAmong(d, at, 1));
        },
      },
      '-',
      {
        label: 'Delete',
        sub: removalSaid(doc, at),
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => {
          run(d => removeElements(d, [element]));
        },
      },
      ...offered(),
    ];
  };
  /* the name typed in place is the node's name */
  const typedIn = (element: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    if (!doc) {
      return;
    }
    const was = doc.nodes[Number(element.slice(2))]?.name;
    if (locked || was === undefined || !text.trim() || text.trim() === was) {
      return;
    }
    void change(d => {
      relabel(d, element, text);
    });
  };
  const stopTyping = (): void => {
    renamingNow.current = null;
    rename(null);
  };
  const laid = doc ? laidOut(doc) : null;
  return { actions, laid, typedIn, stopTyping };
}
