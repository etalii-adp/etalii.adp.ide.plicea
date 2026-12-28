/* What a person does with the types and the notes of a project's structure, by its menus and its keys. */
import {
  type Change,
  type DrawnNote,
  type Item,
  ItemIcon,
  KEYS,
  type KeyScope,
  type MenuEntry,
  type Point,
  type StickyActions,
  type StickyView,
  type ToolHost,
  canvasKeys,
  useStickyNotes,
} from '../../../../../../core/client/portal/tool/kit';
import { type Doc, WAYS, documentOf, fileOf } from '../opened';
import {
  type End,
  addNote,
  attached,
  changeNote,
  elementOf,
  reconnect,
  relabel,
  relationOf,
  removeAll,
  sized,
  turn,
} from '../../operations';
import { h } from 'preact';
import type { StructureDocument } from '../../document';
import type { StructureLanguage } from '../../language';
import type { StructureState } from './structure-state';

/** What the other parts of the page take from here. */
export interface StructureOperations {
  readonly labelTyped: (id: string, text: string) => void;
  readonly keys: KeyScope;
  readonly everything: (place: Point) => MenuEntry[];
  readonly actions: (id: string) => MenuEntry[];
  readonly pressEnd: (event: PointerEvent, id: string) => void;
  readonly notes: {
    menuOf: () => undefined;
    key: (event: KeyboardEvent) => boolean;
    commands: () => MenuEntry[];
    entries: (id: string) => MenuEntry[];
    press: (event: PointerEvent, id: string) => void;
    on: StickyActions;
    shownOf: (drawn: DrawnNote, now: Date) => StickyView;
    typeIn: (id: string, event: MouseEvent) => void;
  };
}

/* what it is handed */
interface StructureOperationsGiven {
  readonly pick: (element: string) => void;
  readonly change: Change<StructureDocument>;
  readonly locked: boolean;
  readonly host: ToolHost;
  readonly item: Item;
  readonly language: StructureLanguage;
  readonly choose: ((way: string) => void) | undefined;
}

/** What a person does with the types and the notes of a project's structure, by its menus and its keys. */
export function useStructureOperations(
  { pick, change, locked, host, item, language, choose }: StructureOperationsGiven,
  {
    selectedNote,
    selecting,
    doc,
    plane,
    markdownOf,
    startOn,
    no,
    run,
    offered,
    rename,
    renamingNow,
    renaming,
    lead,
  }: StructureState,
): StructureOperations {
  const sticky = useStickyNotes<Doc>({
    selected: selectedNote?.is === 'note' ? selectedNote.id : null,
    isSelected: selecting.on,
    pick: id => {
      pick(id ?? '');
    },
    change,
    mark: id => id,
    noteOf: id => {
      const one = elementOf(doc, id);
      return one?.is === 'note' ? one : undefined;
    },
    changeNote,
    removeNote: (d, id) => {
      removeAll(d, [id]);
    },
    sized: (width, height) => sized('note', width, height),
    locked,
    no: 'The canvas cannot be changed.',
    plane,
    menu: (entries, x, y) => {
      host.shell.menu(entries, x, y);
    },
    shows: (note): Partial<StickyView> => {
      const data = { item: note.id, el: note.id, move: note.id, node: note.id };
      const one = elementOf(doc, note.id);
      if (one?.is !== 'note' || !one.of) {
        return { data };
      }
      const { item: of, text, fixed } = markdownOf(one.of);
      return {
        data,
        text: text ?? '',
        coming: text === undefined,
        fileLocked: fixed,
        head: {
          shows: of ? ItemIcon({ host, item: of }) : h('i', null),
          title: of ? `${of.name}: its text is its own file` : 'The document is not in the project any more',
          name: of?.name ?? 'Missing document',
        },
      };
    },
    write: (id, text) => {
      const one = elementOf(doc, id);
      if (one?.is !== 'note' || !one.of) {
        return false;
      }
      const { item: of, text: from } = markdownOf(one.of);
      if (of) {
        void host.shell.editSeveral(() => [{ item: of, doc: text, from }], `Edit ${of.name}`);
      }
      return true;
    },
    drags: (id, event) => {
      startOn(id)(event);
    },
  });
  /* the menu of a note is that of every element, which the surface opens */
  const notes = {
    ...sticky,
    menuOf: () => undefined,
  };
  /* what can be done on the canvas beside its elements, at a place of the document */
  const everything = (place: Point): MenuEntry[] => [
    {
      label: 'Add Note',
      icon: 'note',
      disabled: no,
      action: () => {
        run(d => addNote(d, place, { author: host.shell.me() }));
      },
    },
    ...offered(),
  ];
  /* what can be done to an element or an arrow, for its context menu; to several that are selected, Delete */
  const actions = (id: string): MenuEntry[] => {
    if (selecting.ids.length > 1 && selecting.on(id)) {
      const all = selecting.ids;
      return [
        {
          label: `Delete ${all.length} Selected`,
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => {
              removeAll(d, all);
              return '';
            });
          },
        },
        ...offered(),
      ];
    }
    const arrow = relationOf(doc, id);
    const one = elementOf(doc, id);
    if (!arrow && !one) {
      return [];
    }
    const going = one ? attached(doc, id).length : 0;
    const relabels: MenuEntry = {
      label: arrow ? 'Relabel' : 'Rename',
      shortcut: KEYS.rename,
      disabled: no,
      action: () => {
        rename(id);
      },
    };
    const file = one?.is === 'type' ? fileOf(host, item, one) : undefined;
    const shows = one?.is === 'note' ? documentOf(host, one.of) : undefined;
    return [
      ...(one?.is === 'type'
        ? [
            {
              label: `Open ${language.name} File`,
              shortcut: KEYS.open,
              icon: 'code',
              disabled: file ? null : 'The project has no item of its file',
              action: () => {
                if (file) {
                  host.shell.openDoc(file);
                }
              },
            } satisfies MenuEntry,
          ]
        : one?.is === 'note'
          ? [
              /* a note's own entries but its Delete, which this menu has for every element */
              ...sticky.entries(id).slice(0, 1),
              ...(shows
                ? [
                    {
                      label: 'Open Document',
                      icon: 'doc',
                      action: () => {
                        host.shell.openDoc(shows);
                      },
                    } satisfies MenuEntry,
                  ]
                : []),
            ]
          : [relabels]),
      ...(arrow
        ? [
            {
              label: 'Turn Round',
              icon: 'relation',
              disabled: no,
              action: () => {
                run(d => {
                  turn(d, id);
                  return id;
                });
              },
            } satisfies MenuEntry,
          ]
        : [host.links.entry(item, id, no)]),
      '-',
      {
        label: 'Delete',
        sub: going ? `With the ${going === 1 ? 'relation' : `${going} relations`} attached to it` : undefined,
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => {
          run(d => {
            removeAll(d, [id]);
            return '';
          });
        },
      },
      ...offered(),
    ];
  };
  const labelTyped = (id: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const one = elementOf(doc, id);
    const was = one?.is === 'figure' ? one.label : (relationOf(doc, id)?.label ?? '');
    if (!locked && text.trim() !== was) {
      void change(d => {
        relabel(d, id, text);
      });
    }
  };
  const keys = canvasKeys({ selecting, actions, renaming, ways: WAYS, locked, choose });
  /* leads an end of the selected arrow elsewhere */
  const pressEnd = (event: PointerEvent, id: string): void => {
    const arrow = relationOf(doc, id);
    const which = (event.target as Element).closest<HTMLElement>('[data-end]')?.dataset.end;
    if (!arrow || (which !== 'from' && which !== 'to')) {
      return;
    }
    const stays: End =
      which === 'from'
        ? { id: arrow.to, ...(arrow.toAnchor ? { anchor: arrow.toAnchor } : {}) }
        : { id: arrow.from, ...(arrow.fromAnchor ? { anchor: arrow.fromAnchor } : {}) };
    lead(
      event,
      stays,
      to => {
        run(d => {
          reconnect(d, id, which, to);
          return id;
        });
      },
      { turned: which === 'from', of: id },
    );
  };
  return { labelTyped, keys, everything, actions, pressEnd, notes };
}
