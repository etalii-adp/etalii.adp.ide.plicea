import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { KeyboardEvent } from './events';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { SurfaceNote } from '../../format/model';
import type { HierarchySurfaceDefinition } from './definition';

export interface NoteListProps {
  /** The notes the list shows: those about the box's node, and with a collapsed level, about everything inside it. */
  notes: readonly SurfaceNote[];
  /** The node's number, which the list is titled by. */
  number: string;
  definition: HierarchySurfaceDefinition;
  /** Whether notes can be added, changed or removed: false while the document cannot be changed. */
  canEdit: boolean;
  /** Sends a gesture: the operation, the node (an add) or the note (the others), and its params. */
  onGesture: (operation: string, targetId: string, params: Readonly<Record<string, string>>) => unknown;
  /** The node an add is about. */
  nodeId: string;
  onClose: () => void;
}

export interface Draft {
  kind: string;
  text: string;
  detail: string;
}

/** The icons of a note's controls; what each says is the definition's, as their tooltip. */
export const RESOLVE_ICON = 'mdi-check-circle-outline';

export const REOPEN_ICON = 'mdi-restore';

export const CHANGE_ICON = 'mdi-pencil-outline';

export const REMOVE_ICON = 'mdi-delete-outline';

/** The gap between the list and the icon it opened from, and between the list and the window's edges, in pixels. */
export const GAP = 4;

/* what NoteList is drawn with (useNoteList) */
export interface DrawnNoteList {
  kinds: string[];
  operations: { add: string; change: string; resolve: string; remove: string };
  words: { list: string; add: string; change: string; resolve: string; reopen: string; remove: string };
  changing: { noteId: string; draft: Draft } | null;
  setChanging: Dispatch<StateUpdater<{ noteId: string; draft: Draft } | null>>;
  adding: Draft;
  setAdding: Dispatch<StateUpdater<Draft>>;
  ref: RefObject<HTMLDivElement | null>;
  spot: RefObject<HTMLSpanElement | null>;
  place: { left: number; top: number } | null;
  onKeyDown: (event: KeyboardEvent) => void;
  add: () => void;
  save: () => void;
}

/* what NoteList shows and does, for its template */
export function useNoteList(props: NoteListProps): DrawnNoteList {
  const { definition, onGesture, nodeId, onClose } = props;
  const kinds = Object.keys(definition.noteIcons);
  const { operations, params, words } = definition.notes;
  const [changing, setChanging] = useState<{ noteId: string; draft: Draft } | null>(null);
  const [adding, setAdding] = useState<Draft>({ kind: kinds[0] ?? '', text: '', detail: '' });
  const ref = useRef<HTMLDivElement>(null);
  // Where the list stands in the page, which it is placed against.
  const spot = useRef<HTMLSpanElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // Escape drops a change being typed, and otherwise closes the list.
  const escapeRef = useRef(() => {
    /* nothing to do */
  });
  escapeRef.current = () => {
    changing !== null ? setChanging(null) : onClose();
  };

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        ref.current !== null &&
        !ref.current.contains(event.target) &&
        !(event.target instanceof Element && event.target.closest('.hs-note-mark, .hs-note-add') !== null)
      ) {
        closeRef.current();
      }
    };
    // Escape pressed outside the list counts too: a removed note, or a note opened for a change, takes the focus its
    // button held with it.
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        escapeRef.current();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, []);

  // Under the box's icons, its right edge on theirs, kept in the window; above them where the window has no room below.
  useLayoutEffect(() => {
    const measure = () => {
      const anchor = spot.current?.closest('.hs-box')?.querySelector('.hs-box-icons') ?? spot.current?.parentElement;
      const list = ref.current;
      if (anchor === null || anchor === undefined || list === null) {
        return;
      }
      const at = anchor.getBoundingClientRect();
      const { width, height } = list.getBoundingClientRect();
      const left = Math.max(GAP, Math.min(at.right - width, window.innerWidth - width - GAP));
      const below = at.bottom + GAP;
      const top =
        below + height > window.innerHeight - GAP && at.top - GAP - height >= GAP ? at.top - GAP - height : below;
      setPlace(current => (current !== null && current.left === left && current.top === top ? current : { left, top }));
    };
    measure();
    window.addEventListener('resize', measure);
    // The page scrolls under it: it follows its box.
    document.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      document.removeEventListener('scroll', measure, true);
    };
  });

  // The list keeps its keys: Delete or Enter typed here is not the page's delete or add.
  const onKeyDown = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      escapeRef.current();
    }
  };

  const add = () => {
    if (adding.text.trim() === '') {
      return;
    }
    onGesture(operations.add, nodeId, { [params.kind]: adding.kind, [params.text]: adding.text });
    setAdding({ ...adding, text: '' });
  };

  const save = () => {
    if (changing === null || changing.draft.text.trim() === '') {
      return;
    }
    const { noteId, draft } = changing;
    onGesture(operations.change, noteId, {
      [params.kind]: draft.kind,
      [params.text]: draft.text,
      [params.detail]: draft.detail,
    });
    setChanging(null);
  };
  return { kinds, operations, words, changing, setChanging, adding, setAdding, ref, spot, place, onKeyDown, add, save };
}

/* what NoteRow shows and does, for its template */
export function useNoteRow(): { body: RefObject<HTMLDivElement | null>; tall: boolean } {
  const body = useRef<HTMLDivElement>(null);
  const [tall, setTall] = useState(false);
  useLayoutEffect(() => {
    const element = body.current;
    if (element === null) {
      return;
    }
    const line = Number.parseFloat(getComputedStyle(element).lineHeight) || 20;
    setTall(element.getBoundingClientRect().height > line * 1.5);
  });
  return { body, tall };
}

export interface KindChoiceProps {
  kinds: readonly string[];
  /** The icon of each kind, and the one for a kind without its own. */
  icons: Readonly<Record<string, string>>;
  fallback: string;
  value: string;
  label: string;
  onChange: (kind: string) => void;
}

/* what KindChoice is drawn with (useKindChoice) */
export interface DrawnKindChoice {
  open: boolean;
  setOpen: Dispatch<StateUpdater<boolean>>;
  active: number;
  setActive: Dispatch<StateUpdater<number>>;
  iconOf: (kind: string) => string;
  choose: (kind: string | undefined) => void;
  onKeyDown: (event: KeyboardEvent) => void;
}

/* what KindChoice shows and does, for its template */
export function useKindChoice(props: KindChoiceProps): DrawnKindChoice {
  const { kinds, icons, fallback, value, onChange } = props;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(Math.max(0, kinds.indexOf(value)));
  const iconOf = (kind: string) => icons[kind] ?? fallback;
  const choose = (kind: string | undefined) => {
    setOpen(false);
    if (kind !== undefined && kind !== value) {
      onChange(kind);
    }
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      if (!open) {
        setOpen(true);
        setActive(Math.max(0, kinds.indexOf(value)));
        return;
      }
      setActive(current => (current + step + kinds.length) % kinds.length);
    } else if (open && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      choose(kinds[active]);
    } else if (open && event.key === 'Escape') {
      // Closes the kinds only, not the list around them.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  };
  return { open, setOpen, active, setActive, iconOf, choose, onKeyDown };
}
