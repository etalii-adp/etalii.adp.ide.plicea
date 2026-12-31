/* What a person does with the events of a timeline, by its menus and its keys. */
import type { TimelineDocument } from '../../document';
import {
  $,
  type DeepReadonly,
  type Item,
  KEYS,
  type KeyScope,
  type MenuEntry,
  type ToolHost,
  canvasKeys,
} from '../../../../../../core/client/portal/tool/kit';
import { type VNode, h } from 'preact';
import { nth } from '../../../../../../core/platform/present';
import {
  addAfter,
  addBelow,
  connectionAt,
  connectionKey,
  connectionsOf,
  elementAt,
  elementKey,
  removeAll,
  whyNotEnd,
} from '../../format/operations';
import { WAYS } from '../opened';
import type { TimelineState } from './timeline-state';
import type { TimelineGesturesParts } from './timeline-gestures';

/** What the other parts of the page take from here. */
export interface TimelineOperationsParts {
  readonly actions: (key: string) => MenuEntry[];
  readonly keys: KeyScope;
}

/* what it is handed */
interface TimelineOperationsPartsGiven {
  readonly host: ToolHost;
  readonly item: Item;
  readonly locked: boolean;
  readonly choose: ((way: string) => void) | undefined;
  readonly doc: DeepReadonly<TimelineDocument>;
}

/** What a person does with the events of a timeline, by its menus and its keys. */
export function makeTimelineOperations(
  { host, item, locked, choose, doc }: TimelineOperationsPartsGiven,
  Asked: (props: { label: string; value: string }) => VNode,
  { run, selecting, no, arranging, offered, rename, renaming }: TimelineState,
  { connections }: TimelineGesturesParts,
): TimelineOperationsParts {
  /* asks for a text in a dialog, and gives it to done */
  const ask = (title: string, label: string, value: string, ok: string, done: (text: string) => void): void => {
    host.shell.dialog(title, h(Asked, { label, value }), ok, form => {
      done($<HTMLInputElement>('#tl-ask', form).value.trim());
    });
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.dlg #tl-ask')?.select());
  };
  const giveEnd = (at: number): void => {
    ask('Give it an end', 'End', nth(doc.elements, at).begin, 'Set', end => {
      const why = whyNotEnd(nth(doc.elements, at), end);
      if (why) {
        host.shell.toast(why);
      } else {
        run(d => {
          nth(d.elements, at).end = end;
          return elementKey(at);
        });
      }
    });
  };
  const relabel = (at: number): void => {
    ask('Relabel', 'Label', connections[at]?.label ?? '', 'Set', label => {
      run(d => {
        const one = d.connections?.[at];
        if (one) {
          if (label) {
            one.label = label;
          } else {
            delete one.label;
          }
        }
        return connectionKey(at);
      });
    });
  };
  /* what can be done to an element, a connection, or several that are selected */
  const actions = (key: string): MenuEntry[] => {
    if (selecting.ids.length > 1 && selecting.on(key)) {
      const all = selecting.ids;
      return [
        {
          label: `Delete ${all.length} selected`,
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => removeAll(d, all));
          },
        },
        arranging(),
        ...offered(),
      ];
    }
    const connection = connectionAt(doc, key);
    if (connection >= 0) {
      return [
        {
          label: 'Relabel',
          shortcut: KEYS.rename,
          disabled: no,
          action: () => {
            relabel(connection);
          },
        },
        '-',
        {
          label: 'Delete Relation',
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => removeAll(d, [key]));
          },
        },
        arranging(),
        ...offered(),
      ];
    }
    const at = elementAt(doc, key);
    if (at < 0) {
      return [];
    }
    const element = nth(doc.elements, at);
    const count = connectionsOf(doc, at).length;
    return [
      {
        label: 'Rename',
        shortcut: KEYS.rename,
        disabled: no,
        action: () => {
          rename(key);
        },
      },
      element.end === undefined
        ? {
            label: 'Give It an End',
            disabled: no,
            action: () => {
              giveEnd(at);
            },
          }
        : {
            label: 'Remove Its End',
            disabled: no,
            action: () => {
              run(d => {
                delete nth(d.elements, at).end;
                return key;
              });
            },
          },
      /* linked with an item of another document (ide-links): by its id, or by its place where it has none yet */
      host.links.entry(item, element.id ?? `@e.${at}`, no),
      '-',
      {
        label: 'Add Element After',
        shortcut: KEYS.addChild,
        icon: 'plus',
        disabled: no,
        action: () => {
          run(d => addAfter(d, at), true);
        },
      },
      {
        label: 'Add Element Below',
        shortcut: KEYS.addSibling,
        disabled: no,
        action: () => {
          run(d => addBelow(d, at), true);
        },
      },
      '-',
      arranging(),
      {
        label: count ? `Remove, with ${count === 1 ? 'its relation' : `its ${count} relations`}` : 'Remove',
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => {
          run(d => removeAll(d, [key]));
        },
      },
      ...offered(),
    ];
  };
  /* the keys of the timeline, as every canvas has them (keys.ts) */
  const keys = canvasKeys({ selecting, actions, renaming, ways: WAYS, locked, choose });
  return { actions, keys };
}
