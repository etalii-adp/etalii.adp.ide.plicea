import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { Completion } from './filter-query';
import type { KeyboardEvent } from '../events';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { SurfaceFilter, SurfaceModel } from '../../../format/model';
import type { HierarchySurfaceFilters, HierarchySurfaceLabelDefinition } from '../definition';
import { DOCUMENT_TARGET } from '../fields/list-editing';
import { completionsOf, ITEM_PREFIX, wordAt } from './filter-query';
import type { SortKey } from './sort-menu';
import { present } from '../../../../../../../core/platform/present';

export interface FilterBarProps {
  /** The query applied, as typed. */
  text: string;
  onChange: (text: string) => void;
  sortKeys: readonly SortKey[];
  /** The filters the document stores, in their order. */
  stored: readonly SurfaceFilter[];
  filters: HierarchySurfaceFilters;
  /** Whether a filter can be stored, renamed and removed: false while the document cannot be changed. */
  canEdit: boolean;
  onGesture: (operation: string, targetId: string, params: Readonly<Record<string, string>>) => unknown;
  /** The labels a word can name, with their prefixes, and the lists of their members, which the field completes from. */
  labels: readonly HierarchySurfaceLabelDefinition[];
  optionLists: SurfaceModel['optionLists'];
}

/** What the name field is open for: storing the applied query, or renaming the stored filter it is. */
export type Naming = { kind: 'store' } | { kind: 'rename'; filter: SurfaceFilter };

/* what FilterBar is drawn with (useFilterBar) */
export interface DrawnFilterBar {
  naming: Naming | null;
  name: string;
  setName: Dispatch<StateUpdater<string>>;
  applied: SurfaceFilter | undefined;
  operations: { store: string; rename: string; remove: string };
  field: RefObject<HTMLInputElement | null>;
  setCaret: Dispatch<StateUpdater<number | null>>;
  setActive: Dispatch<StateUpdater<number>>;
  setDismissed: Dispatch<StateUpdater<boolean>>;
  word: { start: number; end: number; typed: string } | null;
  offered: Completion[];
  marked: number;
  complete: (completion: string) => void;
  onQueryKey: (event: KeyboardEvent<HTMLInputElement>) => void;
  track: () => void;
  startNaming: (next: Naming) => void;
  commitName: () => void;
  onNameKey: (event: KeyboardEvent) => void;
}

/* what FilterBar shows and does, for its template */
export function useFilterBar(props: FilterBarProps): DrawnFilterBar {
  const { text, onChange, sortKeys, stored, filters, onGesture, labels, optionLists } = props;
  const [naming, setNaming] = useState<Naming | null>(null);
  const [name, setName] = useState('');
  const applied = stored.find(filter => filter.query === text.trim());
  const { operations, params } = filters;
  const field = useRef<HTMLInputElement>(null);
  // The panel opens on a press of its button, for typing at once.
  useEffect(() => field.current?.focus(), []);
  // Where the caret is while the field has the focus; null while it has not, when nothing is offered.
  const [caret, setCaret] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const word = caret === null ? null : wordAt(text, caret);
  const offered = useMemo(
    () => (word === null || dismissed ? [] : completionsOf(word.typed, labels, optionLists, sortKeys).slice(0, 12)),
    [word?.typed, dismissed, labels, optionLists, sortKeys],
  );
  const marked = Math.min(active, offered.length - 1);

  /** The word being typed becomes `completion`; a prefix stays open for its name, a whole word gets a space after it. */
  const complete = (completion: string) => {
    if (word === null) {
      return;
    }
    const whole = !(
      labels.some(label => label.prefix === completion) ||
      completion === ITEM_PREFIX ||
      completion.endsWith(':')
    );
    const inserted = whole ? `${completion} ` : completion;
    const rest = text.slice(word.end).replace(/^\s+/, '');
    // A whole word brings its own space; a prefix is parted from what follows it.
    const tail = rest === '' || whole ? rest : ` ${rest}`;
    const next = `${text.slice(0, word.start)}${inserted}${tail}`;
    const at = word.start + inserted.length;
    onChange(next);
    setCaret(at);
    setActive(0);
    requestAnimationFrame(() => field.current?.setSelectionRange(at, at));
  };

  const onQueryKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (offered.length === 0) {
      if (event.key === 'ArrowDown' && dismissed) {
        setDismissed(false);
      }
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((marked + (event.key === 'ArrowDown' ? 1 : -1) + offered.length) % offered.length);
    } else if (event.key === 'Enter' || (event.key === 'Tab' && !event.shiftKey)) {
      event.preventDefault();
      complete(present(offered[marked], 'offered[marked]').word);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setDismissed(true);
    }
  };
  const track = () => {
    setCaret(field.current?.selectionStart ?? text.length);
  };

  const startNaming = (next: Naming) => {
    setNaming(next);
    setName(next.kind === 'rename' ? next.filter.name : '');
  };
  const commitName = () => {
    const typed = name.trim();
    if (naming !== null && typed !== '') {
      if (naming.kind === 'store') {
        onGesture(operations.store, DOCUMENT_TARGET, { [params.name]: typed, [params.query]: text.trim() });
      } else if (typed !== naming.filter.name) {
        onGesture(operations.rename, naming.filter.id, { [params.name]: typed });
      }
    }
    setNaming(null);
  };
  const onNameKey = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === 'Enter') {
      event.preventDefault();
      commitName();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setNaming(null);
    }
  };
  return {
    naming,
    name,
    setName,
    applied,
    operations,
    field,
    setCaret,
    setActive,
    setDismissed,
    word,
    offered,
    marked,
    complete,
    onQueryKey,
    track,
    startNaming,
    commitName,
    onNameKey,
  };
}
