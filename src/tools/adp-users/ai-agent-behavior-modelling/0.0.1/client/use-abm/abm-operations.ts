/* What a person does with the elements of an agent behavior model, by its menus and its keys. */
import { $, KEYS, type KeyScope, type MenuEntry, canvasKeys } from '../../../../../../core/client/portal/tool/kit';
import { type Edited, addNode, setKind, setLabel, setNotes } from '../../format/edit';
import { namesIn } from '../../../../../../core/platform/fields';
import { FAMILIES, WAYS, elementOf, nodeIdOf, removedAll } from '../opened';
import { KINDS, counted, familyOf } from '../../format/kinds';
import type { AbmNode } from '../../format/abm-shapes';
import { h } from 'preact';
import { subtreeOf } from '../../format/layout';
import { present } from '../../../../../../core/platform/present';
import { keywordOfNode, takesAnotherChild } from '../../format/body';
import { kindsFor, moveAmong, moveNode, whyNotUnder } from '../../format/move-node';
import { type NotesField, walked } from '../drawn-abm';
import type { AbmState } from './abm-state';

/** What the other parts of the page take from here. */
export interface AbmOperationsParts {
  readonly actions: (element: string) => MenuEntry[];
  readonly everything: () => MenuEntry[];
  readonly typedIn: (element: string, label: string) => void;
  readonly stopTyping: () => void;
  readonly keys: KeyScope;
}

/** What a person does with the elements of an agent behavior model, by its menus and its keys. */
export function makeAbmOperations(
  NotesField: NotesField,
  {
    together,
    run,
    behavior,
    no,
    arranging,
    host,
    selecting,
    change,
    rename,
    item,
    renamingNow,
    locked,
    renaming,
    choose,
    pick,
  }: AbmState,
): AbmOperationsParts {
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  /* a submenu of the eleven kinds, each adding one as made says, disabled where it cannot be added */
  /* the kinds to add, by family; where a key is given, the Do answers it, so that a key adds the commonest node */
  const kindsMenu = (made: (kind: string) => (text: string) => Edited, shortcut?: string): MenuEntry[] =>
    namesIn(FAMILIES).flatMap((family, i) => [
      ...(i ? ['-' as const] : []),
      ...KINDS.filter(one => one.family === family).map(one => ({
        label: one.menu,
        icon: one.icon,
        ...(shortcut && one.id === 'action' ? { shortcut } : {}),
        action: () => {
          run(made(one.id), true);
        },
      })),
    ]);
  /* what can be done on the diagram beside its nodes */
  const everything = (): MenuEntry[] => [
    {
      label: behavior.nodes.length ? 'Add Another Root' : 'Add Root',
      icon: 'plus',
      disabled: no,
      submenu: kindsMenu(one => now => addNode(now, undefined, undefined, one)),
    },
    '-',
    arranging(),
    ...offered(),
  ];
  /* asks for the notes of a node in a dialog */
  const editNotes = (node: AbmNode): void => {
    host.shell.dialog('Notes', h(NotesField, { value: node.notes }), 'Save', form => {
      run(now => setNotes(now, node.id, $<HTMLTextAreaElement>('#abm-notes', form).value));
    });
    requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('.dlg #abm-notes')?.focus());
  };
  /* what can be done to a node, for its context menu; to several that are selected, Delete */
  const actions = (element: string): MenuEntry[] => {
    if (selecting.ids.length > 1 && selecting.on(element)) {
      const all = selecting.ids;
      return [
        {
          label: `Delete ${all.length} Selected`,
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => void change(draft => void (draft.text = removedAll(draft.text, all)), ''),
        },
        ...offered(),
      ];
    }
    const id = nodeIdOf(element);
    const node = id ? behavior.byId.get(id) : undefined;
    if (!node) {
      return [];
    }
    const below = subtreeOf(behavior, node.id).length - 1;
    const siblings = node.parent
      ? present(behavior.byId.get(node.parent), 'behavior.byId.get(node.parent)').children
      : behavior.roots.map(root => root.id);
    const place = siblings.indexOf(node.id);
    const takes = takesAnotherChild(node);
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
        label: 'Edit Notes',
        icon: 'note',
        disabled: no,
        action: () => {
          editNotes(node);
        },
      },
      /* linked with an item of another document (ide-links), by the id on the line of links, or by its place */
      host.links.entry(item, behavior.links.get(node.id) ?? `@${node.id}`, no),
      '-',
      {
        label: 'Add Child',
        icon: 'plus',
        disabled:
          no ??
          (takes
            ? null
            : familyOf(node.kind) === 'leaf'
              ? `"${keywordOfNode(node)}" holds no children.`
              : `"${keywordOfNode(node)}" holds exactly one child, and already has it.`),
        submenu: kindsMenu(one => now => addNode(now, node.id, undefined, one), KEYS.addChild),
      },
      {
        label: 'Kind',
        disabled: no,
        submenu: KINDS.map(one => ({
          label: one.menu,
          icon: one.icon,
          checked: node.kind === one.id,
          disabled: kindsFor(node).includes(one.id)
            ? null
            : `It cannot hold the ${counted(node.children.length, 'child', 'children')} it has.`,
          action: () => {
            run(now => setKind(now, node.id, one.id));
          },
        })),
      },
      '-',
      {
        label: 'Move Earlier',
        shortcut: KEYS.moveLeft,
        disabled: no ?? (place === 0 ? 'It is already the first of its siblings.' : null),
        action: () => {
          run(now => moveAmong(now, node.id, -1));
        },
      },
      {
        label: 'Move Later',
        shortcut: KEYS.moveRight,
        disabled: no ?? (place === siblings.length - 1 ? 'It is already the last of its siblings.' : null),
        action: () => {
          run(now => moveAmong(now, node.id, 1));
        },
      },
      {
        label: 'Move Under',
        disabled: no,
        submenu: [
          {
            label: 'Nothing: Make It a Root',
            icon: 'up',
            disabled: node.parent ? null : 'It is a root.',
            action: () => {
              run(now => moveNode(now, node.id, undefined));
            },
          },
          '-',
          ...behavior.nodes
            .filter(other => familyOf(other.kind) !== 'leaf')
            .map(other => ({
              label: `${keywordOfNode(other)}: ${other.label}`,
              depth: other.id.split('.').length - 1,
              checked: other.id === node.parent,
              disabled: other.id === node.parent ? 'It is under it.' : whyNotUnder(behavior, node, other),
              action: () => {
                run(now => moveNode(now, node.id, other.id));
              },
            })),
        ],
      },
      '-',
      arranging(),
      '-',
      {
        label: 'Delete',
        sub: below ? `With the ${counted(below, 'node', 'nodes')} beneath it` : undefined,
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => void change(draft => void (draft.text = removedAll(draft.text, [element])), ''),
      },
      ...offered(),
    ];
  };
  /* the label typed in place */
  const typedIn = (element: string, label: string): void => {
    renamingNow.current = null;
    rename(null);
    const id = nodeIdOf(element);
    const node = id ? behavior.byId.get(id) : undefined;
    if (locked || !node || label.trim() === node.label) {
      return;
    }
    run(now => setLabel(now, node.id, label));
  };
  const stopTyping = (): void => {
    renamingNow.current = null;
    rename(null);
  };
  const keys = canvasKeys({
    selecting,
    actions,
    renaming,
    ways: WAYS,
    locked,
    choose,
    more: event => {
      if (!event.key.startsWith('Arrow') || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
        return false;
      }
      if (selecting.ids.length > 1) {
        return false;
      }
      const id = nodeIdOf(selecting.ids[0] ?? '');
      if (id && behavior.byId.has(id)) {
        const next = walked(behavior, id, event.key);
        if (next) {
          pick(elementOf(next));
        }
        return true;
      }
      const first = behavior.roots[0];
      if (!first) {
        return false;
      }
      pick(elementOf(first.id));
      return true;
    },
  });
  return { actions, everything, typedIn, stopTyping, keys };
}
