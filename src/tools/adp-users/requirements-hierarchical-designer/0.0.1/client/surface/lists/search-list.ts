import type { Dispatch, StateUpdater } from 'preact/hooks';
import { useId, useMemo, useState } from 'preact/hooks';
import type { KeyboardEvent } from '../events';

export interface SearchListItem {
  id: string;
  label: string;
}

export interface SearchListProps {
  /** What the list is for, read out with the search field. */
  label: string;
  items: readonly SearchListItem[];
  /** The ids that are chosen now. */
  selected: readonly string[];
  /** Shown in the search field while it is empty. */
  placeholder?: string;
  /** An item was picked - or, when it was already chosen, picked again. */
  onPick: (id: string) => void;
  /**
   * The typed text matches no item and the user asked for it to exist. Left out, the list only
   * picks: nothing offers to create.
   */
  onCreate?: (text: string, kind?: string) => void;
  /**
   * The kinds of item `onCreate` can make, each offered as its own "Create" row and passed back as `kind`: a diagram's element
   * kinds, for a relation to one (spec 092, FR-025). Left out, one "Create" row makes the one kind there is.
   */
  createKinds?: readonly SearchListItem[];
  /** Escape was pressed in the list. */
  onClose?: () => void;
}

/** What a row of the list is: an item to pick, or the offer to create what was typed. */
export type Row = { kind: 'item'; item: SearchListItem } | { kind: 'create'; text: string; made?: SearchListItem };

/** The items whose label holds the typed text, case ignored; all of them for no text. */
export function matching(items: readonly SearchListItem[], text: string): SearchListItem[] {
  const wanted = text.trim().toLowerCase();
  return wanted === '' ? [...items] : items.filter(item => item.label.toLowerCase().includes(wanted));
}

/* what SearchList is drawn with (useSearchList) */
export interface DrawnSearchList {
  text: string;
  setText: Dispatch<StateUpdater<string>>;
  setActive: Dispatch<StateUpdater<number>>;
  listId: string;
  rows: Row[];
  current: number;
  choose: (row: Row | undefined) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

/* what SearchList shows and does, for its template */
export function useSearchList(props: SearchListProps): DrawnSearchList {
  const { items, onPick, onCreate, createKinds, onClose } = props;
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const listId = useId();

  const rows = useMemo<Row[]>(() => {
    const found: Row[] = matching(items, text).map(item => ({ kind: 'item', item }));
    const typed = text.trim();
    // Offered only for text that names no item exactly: creating a second "Capital" beside the
    // first is never what was meant.
    if (
      onCreate !== undefined &&
      typed !== '' &&
      !items.some(item => item.label.toLowerCase() === typed.toLowerCase())
    ) {
      if (createKinds === undefined) {
        found.push({ kind: 'create', text: typed });
      } else {
        found.push(...createKinds.map((made): Row => ({ kind: 'create', text: typed, made })));
      }
    }
    return found;
  }, [items, text, onCreate, createKinds]);

  const current = Math.min(active, Math.max(0, rows.length - 1));

  const choose = (row: Row | undefined) => {
    if (row === undefined) {
      return;
    }
    if (row.kind === 'item') {
      onPick(row.item.id);
    } else {
      if (row.made === undefined) {
        onCreate?.(row.text);
      } else {
        onCreate?.(row.text, row.made.id);
      }
      setText('');
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive(Math.min(current + 1, rows.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive(Math.max(current - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      choose(rows[current]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose?.();
    }
  };
  return { text, setText, setActive, listId, rows, current, choose, onKeyDown };
}
