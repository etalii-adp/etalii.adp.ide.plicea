/* What can be done to the elements of a diagram that each have a name and a place of their own: a menu, the keys of its
   entries, and the name typed in place. A tool says how one is named, linked and taken away; what else its menus hold
   it adds itself. */
import { KEYS } from '../../../keys/default-keys';
import type { KeyScope } from '../../../keys';
import type { DeepReadonly } from '../../../../contract/types';
import type { Diagram, DiagramFinding } from '../diagram';
import type { MenuEntry } from '../../../../contract/popups';
import type { Shown } from '../../parts';
import { canvasKeys } from './select';

/** How a tool names, links and takes away the elements of its document. */
export interface NamedElements<T> {
  /* the name of an element; undefined where there is none */
  readonly nameOf: (doc: DeepReadonly<T>, element: string) => string | undefined;
  readonly setName: (doc: T, element: string, name: string) => void;
  readonly remove: (doc: T, elements: readonly string[]) => void;
  /* what Link knows an element by: its id, or, where it has none yet, its key among the items of the document */
  readonly linkKey: (doc: DeepReadonly<T>, element: string) => string;
}

/** What a person does with the elements of a diagram, by the menus, the keys and the field of a name. */
export interface NamedControls {
  readonly actions: (element: string) => MenuEntry[];
  readonly typed: (element: string, text: string) => void;
  /* starts typing a name, as a double click does */
  readonly renames: (element: string) => void;
  readonly keys: KeyScope;
  /* the menu of what was right-clicked, and otherwise that of the diagram, where it has one */
  readonly menu: (event: MouseEvent) => void;
}

/** What a person does with the elements of a diagram that each have a name and a place of their own. */
export function namedControls<T, F extends DiagramFinding>(
  { host, item, pick, locked, change }: Pick<Shown<T>, 'host' | 'item' | 'pick' | 'locked' | 'change'>,
  { doc, no, run, rename, renaming, selecting, offered, noteEntries }: Diagram<T, F>,
  { nameOf, setName, remove, linkKey }: NamedElements<T>,
): NamedControls {
  const renames = (element: string): void => {
    if (!locked) {
      rename(element);
    }
  };
  const removal = (label: string, elements: readonly string[]): MenuEntry => ({
    label,
    shortcut: KEYS.remove,
    icon: 'trash',
    disabled: no,
    action: () => {
      run(d => {
        remove(d, elements);
        return '';
      });
    },
  });
  const actions = (element: string): MenuEntry[] => {
    if (!doc || nameOf(doc, element) === undefined) {
      return [];
    }
    if (selecting.ids.length > 1 && selecting.on(element)) {
      return [removal(`Delete ${selecting.ids.length} Selected`, selecting.ids), ...offered()];
    }
    const link = host.links.entry(item, linkKey(doc, element), no);
    return [
      {
        label: 'Rename',
        shortcut: KEYS.rename,
        disabled: no,
        action: () => {
          renames(element);
        },
      },
      ...(link ? [link] : []),
      '-',
      removal('Delete', [element]),
      ...offered(),
    ];
  };
  return {
    actions,
    renames,
    typed: (element, text) => {
      rename(null);
      const name = text.trim();
      const was = doc ? nameOf(doc, element) : undefined;
      if (!locked && was !== undefined && name && name !== was) {
        void change(d => {
          setName(d, element, name);
        });
      }
    },
    keys: canvasKeys({ selecting, actions, renaming, locked }),
    menu: event => {
      const element = (event.target as Element).closest('[data-el]')?.getAttribute('data-el') ?? undefined;
      if (element && !selecting.on(element)) {
        pick(element);
      }
      const entries = element ? actions(element) : [...noteEntries(), ...offered().filter(entry => entry !== '-')];
      if (entries.length) {
        host.shell.menu(entries, event.clientX, event.clientY);
      }
    },
  };
}
