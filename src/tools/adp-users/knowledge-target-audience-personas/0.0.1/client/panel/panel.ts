/* What the panel of descriptions beside a target audience personas diagram does: what is
   described in it, and how its entries are added, renamed, moved and taken away. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { MenuEntry } from '../../../../../../core/client/portal/tool/kit';
import type { PersonaAspect, PersonaSort, PersonasDocument } from '../../document';
import { COLOR, ICONS, MANY } from '../../disk/values';
import { addEntry, entriesOf, moveEntry, removeEntry, renameEntry } from '../../format/entries';
import { listOf, opinionNamed, placeOf, sortOf } from '../../format/operations';
import { nth } from '../../../../../../core/platform/present';
import type { Drawing } from '../drawing';

/** What is described: the one element that is selected. */
export interface Subject {
  readonly id: string;
  readonly sort: PersonaSort;
  readonly name: string;
  readonly says: string;
  readonly icon: string;
  readonly color: string;
  readonly entries: ReadonlyArray<Readonly<PersonaAspect>>;
}
/** What the panel describes now; nothing while nothing, or more than one thing, is selected. */
export function subjectOf({ drawn: { doc }, state }: Drawing): Subject | null {
  const [element, other] = state.selecting.ids;
  const [place, sort] = [placeOf(element ?? ''), sortOf(element ?? '')];
  if (!place || !sort || other !== undefined) {
    return null;
  }
  const entries = entriesOf(doc, sort);
  if (place.what === 'o') {
    const opinion = doc.opinions[place.at];
    return opinion
      ? {
          id: opinion.id,
          sort,
          name: opinionNamed(doc, opinion),
          says: 'Opinion',
          icon: ICONS.opinion,
          color: opinion.color ?? COLOR.opinion,
          entries,
        }
      : null;
  }
  const topic = place.what === 't' ? doc.topics[place.at] : undefined;
  const one = topic ?? (place.what === 'p' ? doc.personas[place.at] : undefined);
  return one
    ? {
        id: one.id,
        sort,
        name: one.name,
        says: topic ? 'Topic' : 'Persona',
        icon: topic ? (topic.icon ?? ICONS.topic) : ICONS.persona,
        color: one.color ?? COLOR[sort],
        entries,
      }
    : null;
}

export interface Written {
  readonly text: string;
  readonly typing: (text: string) => void;
  readonly done: () => void;
  readonly leave: () => void;
}
/** What is typed in a field of the panel: kept on the page until the field is left, so that nobody else's change takes
    it away, and kept in the document as well where the field goes because something else is selected. */
export function useWritten(kept: string, keep: (text: string) => Promise<void> | undefined): Written {
  const [shown, setShown] = useState<string | null>(null);
  const draft = useRef<string | null>(null);
  const typing = (text: string | null): void => {
    draft.current = text;
    setShown(text);
  };
  const done = (): void => {
    const said = draft.current;
    draft.current = null;
    if (said === null || said.trim() === kept) {
      setShown(null);
      return;
    }
    void Promise.resolve(keep(said)).finally(() => {
      /* unless typing went on meanwhile */
      if (draft.current === null) {
        setShown(null);
      }
    });
  };
  const last = useRef(done);
  last.current = done;
  useEffect(
    () => () => {
      last.current();
    },
    [],
  );
  return {
    text: shown ?? kept,
    typing,
    done,
    leave: () => {
      typing(null);
    },
  };
}

/** The field a new entry is named in. */
export function useNewEntry({ add }: Pick<EntryActions, 'add'>): {
  readonly name: string;
  readonly typing: (name: string) => void;
  readonly added: (event: Event) => void;
} {
  const [name, typing] = useState('');
  return {
    name,
    typing,
    added: event => {
      event.preventDefault();
      if (name.trim()) {
        add(name);
        typing('');
      }
    },
  };
}
/** What is done with the entries of a sort. */
export interface EntryActions {
  readonly add: (name: string) => void;
  readonly rename: (id: string, name: string) => Promise<void>;
  readonly remove: (entry: Readonly<PersonaAspect>) => void;
  readonly menu: (event: MouseEvent, entry: Readonly<PersonaAspect>) => void;
}

/** What a person does with the entries of a sort. */
export function entryActions({ shown, state, drawn: { doc } }: Drawing, sort: PersonaSort): EntryActions {
  const { change, host } = shown;
  const entries = entriesOf(doc, sort);
  const act = (by: (d: PersonasDocument) => void): Promise<void> => change(by);
  /* an entry that others of its sort have too goes from all of them, which is asked first */
  const remove = ({ id, name }: Readonly<PersonaAspect>): void => {
    const many = listOf(doc, sort).length;
    const go = (): void =>
      void act(d => {
        removeEntry(d, id);
      });
    if (many < 2) {
      go();
      return;
    }
    host.shell.dialog(
      'Remove Entry',
      `"${name}" describes every ${sort} of this diagram. Removing it takes it away from all ${many} ${MANY[sort]}, with everything that is written under it.`,
      `Remove from all ${many}`,
      go,
    );
  };
  return {
    add: name => {
      void act(d => void addEntry(d, sort, name));
    },
    rename: (id, name) =>
      act(d => {
        renameEntry(d, id, name);
      }),
    remove,
    menu: (event, entry) => {
      event.preventDefault();
      const at = entries.findIndex(one => one.id === entry.id);
      const move = (label: string, icon: string, to: number): MenuEntry => ({
        label,
        icon,
        disabled: state.no ?? (to < 0 || to >= entries.length),
        action: () => {
          void act(d => {
            moveEntry(d, entry.id, to);
          });
        },
      });
      const many = listOf(doc, sort).length;
      host.shell.menu(
        [
          move('Move Up', 'up', at - 1),
          move('Move Down', 'down', at + 1),
          '-',
          {
            label: 'Remove Entry',
            sub: many > 1 ? `From all ${many} ${MANY[sort]}` : undefined,
            icon: 'trash',
            disabled: state.no,
            action: () => {
              remove(nth(entries, at));
            },
          },
        ],
        event.clientX,
        event.clientY,
      );
    },
  };
}
