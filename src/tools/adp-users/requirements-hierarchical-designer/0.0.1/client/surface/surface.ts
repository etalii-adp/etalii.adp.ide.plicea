import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { QueryWord } from './filter-query';
import type { RefObject } from 'preact';
import type { HierarchySurfaceFilters } from './definition';
import type { NoteMark } from './note-mark';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { KEYS, pressed, type KeyScope } from '../../../../../../core/client/common/tool/kit';
import type { SurfaceModel, SurfaceNode } from '../../format/model';
import type { HierarchySurfaceAdd, HierarchySurfaceDefinition } from './definition';
import { addedNode } from './add-control';
import { deleteCount } from './confirm-delete';
import type { EntryEditing, EntryTextAttribute, OpenField } from './entry-editing';
import { type DragEntry, type DropHint, type EntryDrop, slotIndex, useDragEntry } from './drag-entry';
import { ancestorsOf, descendantsOf, type HierarchyIndex, indexOf, levelsBelow, levelsThatFit } from './layout';
import { type ColumnWidths, useColumnWidths } from './column-widths';
import { type Narrowing, narrowingOf, parseQuery, queryText, unhiding } from './filter-query';
import { noteMarkOf } from './note-mark';
import { revealOf } from './reveal';
import { present } from '../../../../../../core/platform/present';

/** A key with the modifiers held, as the backend matches it against an action's shortcut. */
export interface HierarchySurfaceChord {
  key: string;
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  meta: boolean;
}

export interface HierarchySurfaceProps {
  model: SurfaceModel;
  definition: HierarchySurfaceDefinition;
  /**
   * Sends one gesture: an operation of the specification, the node it is about, and its parameters. Resolves to the
   * refusal as a sentence, or `""` when it was accepted; anything else is taken as accepted.
   */
  onGesture: (operation: string, targetId: string, params: Readonly<Record<string, string>>) => unknown;
  /** Sends a key pressed on a selected node to the backend's actions; resolves to the refusal, or `""`. */
  onShortcut?: (nodeId: string, chord: HierarchySurfaceChord) => Promise<string>;
  selectedNode?: string;
  onSelectNode?: (id: string) => void;
  pendingEdits?: number;
}

/** Whether a node's id is its number, which a gesture can name; `line/<n>` ids last only as long as one model. */
export const isLineId = (id: string): boolean => id.startsWith('line/');

/** A panel that hangs under a button of the header: which one, and where from the top and the right of the window. */
export interface HeaderPanel {
  kind: 'filter' | 'sort';
  top: number;
  right: number;
}

/* what HierarchySurface is drawn with (useHierarchySurface) */
export interface DrawnHierarchySurface {
  index: HierarchyIndex;
  setFocus: (id: string) => void;
  selected: string;
  field: OpenField | null;
  setField: Dispatch<StateUpdater<OpenField | null>>;
  conflict: boolean;
  setConflict: Dispatch<StateUpdater<boolean>>;
  deleting: { nodeId: string; question: string } | null;
  setDeleting: Dispatch<StateUpdater<{ nodeId: string; question: string } | null>>;
  openNotes: string;
  setOpenNotes: Dispatch<StateUpdater<string>>;
  query: string;
  setQuery: Dispatch<StateUpdater<string>>;
  words: QueryWord[];
  narrowing: Narrowing;
  pageRef: RefObject<HTMLDivElement | null>;
  candidates: SurfaceNode[];
  focused: string;
  rootLevel: number;
  columns: ColumnWidths;
  fit: number;
  readOnly: boolean;
  inside: boolean;
  showHidden: (id: string) => void;
  closeField: () => void;
  commitField: () => void;
  editingOf: (node: SurfaceNode) => EntryEditing | undefined;
  isCollapsed: (node: SurfaceNode) => boolean;
  toggle: (node: SurfaceNode) => void;
  select: (id: string) => void;
  reveal: (targetId: string) => void;
  addTo: (levelId: string, what: HierarchySurfaceAdd) => void;
  drag: DragEntry;
  remove: (node: SurfaceNode, ask?: boolean) => void;
  keys: KeyScope;
  roots: SurfaceNode[];
  entries: SurfaceNode[];
  filters: HierarchySurfaceFilters | undefined;
  sortKeys: Array<{ key: string; label: string }>;
  trail: SurfaceNode[];
  panel: HeaderPanel | null;
  setPanel: Dispatch<StateUpdater<HeaderPanel | null>>;
  togglePanel: (kind: 'sort' | 'filter', from: HTMLElement) => void;
}

/* what HierarchySurface shows and does, for its template */
export function useHierarchySurface(props: HierarchySurfaceProps): DrawnHierarchySurface {
  const { model, definition, onGesture, onShortcut, selectedNode, onSelectNode, pendingEdits = 0 } = props;
  const index = useMemo(() => indexOf(model), [model]);
  // The page's left edge, and whether it shows what is inside that level rather than the level itself.
  const [focus, setFocusAt] = useState({ id: '', inside: false });
  const setFocus = useCallback((id: string) => {
    setFocusAt({ id, inside: false });
  }, []);
  const [selected, setSelected] = useState(selectedNode ?? '');
  // Collapsing an entry with no number of its own is the page's alone: the document has nothing to keep it by.
  const [localCollapse, setLocalCollapse] = useState<ReadonlySet<string>>(new Set());
  const [width, setWidth] = useState(0);
  const [field, setField] = useState<OpenField | null>(null);
  const [conflict, setConflict] = useState(false);
  const [deleting, setDeleting] = useState<{ nodeId: string; question: string } | null>(null);
  // The node whose list of notes is open; one at a time.
  const [openNotes, setOpenNotes] = useState('');
  // The query the bar applies, as typed; it is the page's own, never sent until it is stored.
  const [query, setQuery] = useState('');
  // The panel open under the header's buttons, the filter's or the sort's, and where its button ends.
  const [panel, setPanel] = useState<HeaderPanel | null>(null);
  const togglePanel = useCallback((kind: HeaderPanel['kind'], from: HTMLElement) => {
    const box = from.getBoundingClientRect();
    setPanel(current =>
      current?.kind === kind ? null : { kind, top: box.bottom + 4, right: Math.max(8, innerWidth - box.right) },
    );
  }, []);
  const panelOpen = panel !== null;
  useEffect(() => {
    if (!panelOpen) {
      return;
    }
    // A press beside the panel and its buttons closes it, and so does Escape.
    const pressed = (event: PointerEvent) => {
      const at = event.target instanceof Element ? event.target : null;
      if (at?.closest('.hs-panel, .hs-header-tools') == null) {
        setPanel(null);
      }
    };
    const keyed = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPanel(null);
      }
    };
    document.addEventListener('pointerdown', pressed, true);
    document.addEventListener('keydown', keyed);
    return () => {
      document.removeEventListener('pointerdown', pressed, true);
      document.removeEventListener('keydown', keyed);
    };
  }, [panelOpen]);
  const words = useMemo(() => parseQuery(query, definition.labels), [query, definition.labels]);
  const narrowing = useMemo(() => narrowingOf(model, index, words), [model, index, words]);
  const pageRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef(field);
  fieldRef.current = field;
  // The page as it was when an add was asked for, until the node it adds arrives; then its title opens for typing.
  const awaitingAdd = useRef<readonly SurfaceNode[] | null>(null);
  const pendingRef = useRef(pendingEdits);
  pendingRef.current = pendingEdits;
  // The node a reference box asked to show, until its box is on the page to scroll to.
  const revealing = useRef<string | null>(null);
  // What a reference can name: a node without a number of its own cannot be written as one.
  const candidates = useMemo(() => model.nodes.filter(node => !isLineId(node.id)), [model.nodes]);

  useEffect(() => {
    setSelected(selectedNode ?? '');
  }, [selectedNode]);

  // A focus on a node the file no longer has falls back to the whole page.
  const focused = focus.id !== '' && index.byId.has(focus.id) ? focus.id : '';

  useLayoutEffect(() => {
    const page = pageRef.current;
    if (page === null) {
      return;
    }
    setWidth(page.clientWidth);
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(() => {
      setWidth(page.clientWidth);
    });
    observer.observe(page);
    return () => {
      observer.disconnect();
    };
  }, []);

  // The depth of the page's left column, 1 for the top levels: a column's width is kept by its depth.
  const rootLevel = focused === '' ? 1 : ancestorsOf(index, focused).length + (focus.inside ? 2 : 1);
  const columns = useColumnWidths(model.widths, definition.widths, onGesture);
  const fit = levelsThatFit(width, column => columns.widthOf(rootLevel + column));
  const readOnly = model.readOnlyReason !== '';
  // Where only one level fits, a level made the left edge shows its sub-levels in its place: beside it they cannot fit.
  const inside = focused !== '' && focus.inside;

  /** The mark of a level's hidden levels shows them: the level becomes the left edge, or its sub-levels do. */
  const showHidden = useCallback(
    (id: string) => {
      setFocusAt({ id, inside: fit < 2 });
    },
    [fit],
  );

  // A change from outside while a field is open asks what to do with the text; the page itself is already the file's.
  useEffect(() => {
    if (model.cause === 'outside' && fieldRef.current !== null) {
      setConflict(true);
    }
  }, [model]);

  const closeField = useCallback(() => {
    setField(null);
    setConflict(false);
  }, []);

  const commitField = useCallback(() => {
    const open = fieldRef.current;
    if (open === null) {
      return;
    }
    closeField();
    const node = index.byId.get(open.nodeId);
    // Unchanged is no edit. A node the file no longer has is still sent: refusing it is the file's to say.
    if (node !== undefined && node[open.attribute] === open.text) {
      return;
    }
    const operation =
      open.attribute === 'title' ? definition.operations.setTitle : definition.operations.setDescription;
    onGesture(operation, open.nodeId, { [open.attribute]: open.text });
  }, [closeField, index, definition.operations, onGesture]);

  const editingOf = useCallback(
    (node: SurfaceNode): EntryEditing | undefined =>
      readOnly
        ? undefined
        : {
            field: field !== null && field.nodeId === node.id ? field : null,
            open: (attribute: EntryTextAttribute) => {
              setField({
                nodeId: node.id,
                attribute,
                text: node[attribute],
                label: `${attribute === 'title' ? 'Title' : 'Description'} of ${node.number}`,
              });
            },
            change: (text: string) => {
              setField(current => (current === null ? null : { ...current, text }));
            },
            commit: commitField,
            cancel: closeField,
            references: candidates,
          },
    [readOnly, field, commitField, closeField, candidates],
  );

  const isCollapsed = useCallback(
    (node: SurfaceNode) => (localCollapse.has(node.id) ? !node.collapsed : node.collapsed),
    [localCollapse],
  );

  const toggle = useCallback(
    (node: SurfaceNode) => {
      if (isLineId(node.id) || readOnly) {
        setLocalCollapse(current => {
          const next = new Set(current);
          if (next.has(node.id)) {
            next.delete(node.id);
          } else {
            next.add(node.id);
          }
          return next;
        });
        return;
      }
      onGesture(definition.operations.toggleCollapsed, node.id, {});
    },
    [onGesture, definition.operations.toggleCollapsed, readOnly],
  );

  const select = useCallback(
    (id: string) => {
      setSelected(id);
      onSelectNode?.(id);
    },
    [onSelectNode],
  );

  /**
   * Shows the node a reference box or a finding names: the query without the words that hide it, the focus that keeps
   * it in sight, every level above it expanded, selected.
   */
  const reveal = useCallback(
    (targetId: string) => {
      const plan = revealOf(index, targetId, focused, fit, isCollapsed);
      if (plan === null) {
        return;
      }
      const unhidden = unhiding(model, index, words, targetId);
      if (unhidden.length !== words.length) {
        setQuery(queryText(unhidden));
      }
      setFocus(plan.focus);
      for (const level of plan.expand) {
        toggle(level);
      }
      select(targetId);
      revealing.current = targetId;
    },
    [model, index, words, focused, fit, isCollapsed, toggle, select],
  );

  // Once the revealed node's box is on the page, which can take the model an expand brings, it is scrolled to.
  useEffect(() => {
    const id = revealing.current;
    const box = id === null ? null : pageRef.current?.querySelector(`.hs-box[data-node-id="${id}"]`);
    if (box !== null && box !== undefined) {
      revealing.current = null;
      box.scrollIntoView?.({ block: 'nearest' });
    }
  });

  // The node an add asked for has arrived: it is shown, where the page's width hides it too, selected, and its title is
  // open for typing.
  useEffect(() => {
    const before = awaitingAdd.current;
    if (before === null || before === model.nodes) {
      return;
    }
    const added = addedNode(before, model.nodes);
    if (added !== undefined) {
      awaitingAdd.current = null;
      reveal(added.id);
      setField({ nodeId: added.id, attribute: 'title', text: added.title, label: `Title of ${added.number}` });
      return;
    }
    // An edit that added nothing, with nothing else on its way, ends the wait: the add was not written.
    if (model.cause === 'edit' && pendingRef.current === 0) {
      awaitingAdd.current = null;
    }
  }, [model, reveal]);

  /** Sends an add, from a control or a key; a refusal ends the wait for its node at once. */
  const add = useCallback(
    (send: () => unknown) => {
      awaitingAdd.current = model.nodes;
      void Promise.resolve(send()).then(refusal => {
        if (typeof refusal === 'string' && refusal !== '') {
          awaitingAdd.current = null;
        }
      });
    },
    [model.nodes],
  );

  const addTo = useCallback(
    (levelId: string, what: HierarchySurfaceAdd) => {
      add(() => onGesture(what.operation, levelId, {}));
    },
    [add, onGesture],
  );

  const move = useCallback(
    (dragged: SurfaceNode, drop: EntryDrop) =>
      onGesture(
        dragged.role === 'level' ? definition.operations.moveLevel : definition.operations.moveEntry,
        dragged.id,
        {
          [definition.moveParams.into]: drop.into,
          [definition.moveParams.after]: drop.after,
        },
      ),
    [onGesture, definition.operations.moveLevel, definition.operations.moveEntry, definition.moveParams],
  );
  const drag = useDragEntry(index, move);

  /**
   * Delete on a selected node: by the key, at once when nothing concerns it, otherwise after the definition's question;
   * by the control on its box, always after a question that says what it takes.
   */
  const remove = useCallback(
    (node: SurfaceNode, ask = false) => {
      const count = deleteCount(model, index, node.id);
      if (count < definition.deletion.threshold) {
        if (!ask) {
          onGesture(definition.operations.delete, node.id, {});
          return;
        }
        setDeleting({ nodeId: node.id, question: `Delete ${node.number} ${node.title}? Nothing else concerns it.` });
        return;
      }
      setDeleting({ nodeId: node.id, question: definition.deletion.message(node.number, count) });
    },
    [model, index, definition.deletion, definition.operations.delete, onGesture],
  );

  // The keys of the surface (keys.ts): Delete takes the selected node away, and a chord of the definition goes to the
  // backend as a shortcut; a field keeps its own keys, Enter and Delete among them.
  const keys: KeyScope = {
    keys: event => {
      const node = index.byId.get(selected);
      if (readOnly || node === undefined) {
        return false;
      }
      if (pressed(event, KEYS.remove)) {
        remove(node);
        return true;
      }
      if (onShortcut !== undefined && (event.ctrlKey || event.metaKey) && definition.shortcutKeys.includes(event.key)) {
        const chord = { key: event.key, ctrl: true, shift: event.shiftKey, alt: event.altKey, meta: false };
        add(() => onShortcut(node.id, chord));
        return true;
      }
      return false;
    },
  };

  const roots = (
    focused === ''
      ? (index.children.get('') ?? [])
      : inside
        ? (index.children.get(focused) ?? []).filter(node => node.role === 'level')
        : [present(index.byId.get(focused), 'index.byId.get(focused)')]
  ).filter(narrowing.shows);
  const entries = model.nodes.filter(node => node.role === 'entry');
  const filters = definition.filters;
  const sortKeys = useMemo(
    () => [
      ...(filters?.sortKeys ?? []),
      ...definition.labels
        .filter(label => !label.many)
        .map(label => ({ key: label.label, label: label.pick?.words.value ?? label.label })),
    ],
    [filters, definition.labels],
  );
  // The trail follows the selection, and the focus while nothing is selected: the levels down to the one it stands in.
  const anchor = index.byId.get(selected) ?? index.byId.get(focused);
  const trail =
    anchor === undefined
      ? []
      : anchor.role === 'level'
        ? [...ancestorsOf(index, anchor.id), anchor]
        : ancestorsOf(index, anchor.id);
  return {
    index,
    setFocus,
    selected,
    field,
    setField,
    conflict,
    setConflict,
    deleting,
    setDeleting,
    openNotes,
    setOpenNotes,
    query,
    setQuery,
    words,
    narrowing,
    pageRef,
    candidates,
    focused,
    rootLevel,
    columns,
    fit,
    readOnly,
    inside,
    showHidden,
    closeField,
    commitField,
    editingOf,
    isCollapsed,
    toggle,
    select,
    reveal,
    addTo,
    drag,
    remove,
    keys,
    roots,
    entries,
    filters,
    sortKeys,
    trail,
    panel,
    setPanel,
    togglePanel,
  };
}

export interface NodeViewProps {
  node: SurfaceNode;
  /** The node's level counted from the page's left edge. */
  depth: number;
  /** The depth of the page's left column, 1 for the top levels. */
  rootLevel: number;
  /** The widths of the columns of levels, by depth. */
  columns: ColumnWidths;
  /** Whether a column's right edge is dragged to change its width. */
  resizable: boolean;
  fit: number;
  index: HierarchyIndex;
  model: SurfaceModel;
  definition: HierarchySurfaceDefinition;
  selected: string;
  isCollapsed: (node: SurfaceNode) => boolean;
  onToggle: (node: SurfaceNode) => void;
  onSelect: (id: string) => void;
  onFocus: (id: string) => void;
  onShowHidden: (id: string) => void;
  /** Asks to delete a node by the control on its box; absent when the document cannot be changed. */
  onDelete?: (node: SurfaceNode) => void;
  editingOf: (node: SurfaceNode) => EntryEditing | undefined;
  /** Adds into a level by one of its controls; absent when the document cannot be changed. */
  onAdd?: (levelId: string, what: HierarchySurfaceAdd) => void;
  /** Dragging a node by its grip; absent when the document cannot be changed. */
  drag?: DragEntry;
  /** The node whose list of notes is open, or empty. */
  openNotes: string;
  onToggleNotes: (id: string) => void;
  onGesture: HierarchySurfaceProps['onGesture'];
  readOnly: boolean;
  onReveal: (id: string) => void;
  /** What the bar's query leaves of the page, and the order of a level's entries. */
  narrowing: Narrowing;
}

/* what NodeView is drawn with (useNodeView) */
export interface DrawnNodeView {
  node: SurfaceNode;
  depth: number;
  rootLevel: number;
  columns: ColumnWidths;
  resizable: boolean;
  index: HierarchyIndex;
  model: SurfaceModel;
  definition: HierarchySurfaceDefinition;
  selected: string;
  onToggle: (node: SurfaceNode) => void;
  onSelect: (id: string) => void;
  onFocus: (id: string) => void;
  onShowHidden: (id: string) => void;
  onDelete: ((node: SurfaceNode) => void) | undefined;
  editingOf: (node: SurfaceNode) => EntryEditing | undefined;
  onAdd: ((levelId: string, what: HierarchySurfaceAdd) => void) | undefined;
  drag: DragEntry | undefined;
  onToggleNotes: (id: string) => void;
  onGesture: (operation: string, targetId: string, params: Readonly<Record<string, string>>) => unknown;
  readOnly: boolean;
  onReveal: (id: string) => void;
  collapsed: boolean;
  level: boolean;
  about: Set<string>;
  notes: NoteMark | null;
  notesOpen: boolean;
  entries: SurfaceNode[];
  subLevels: SurfaceNode[];
  showsSubLevels: boolean;
  hiddenLevels: number;
}

/* what NodeView shows and does, for its template */
export function useNodeView(props: NodeViewProps): DrawnNodeView {
  const {
    node,
    depth,
    rootLevel,
    columns,
    resizable,
    fit,
    index,
    model,
    definition,
    selected,
    isCollapsed,
    onToggle,
    onSelect,
    onFocus,
    onShowHidden,
    onDelete,
    editingOf,
    onAdd,
    drag,
    openNotes,
    onToggleNotes,
    onGesture,
    readOnly,
    onReveal,
    narrowing,
  } = props;
  const collapsed = isCollapsed(node);
  const level = node.role === 'level';
  // A collapsed level's mark counts every note inside it, since nothing inside it shows.
  const about = useMemo(
    () => new Set([node.id, ...(level && collapsed ? descendantsOf(index, node.id).map(inner => inner.id) : [])]),
    [index, node.id, level, collapsed],
  );
  const notes = noteMarkOf(model.notes, about, definition);
  const notesOpen = openNotes === node.id;
  const children = (index.children.get(node.id) ?? []).filter(narrowing.shows);
  const entries = narrowing.order(children.filter(child => child.role !== 'level'));
  const subLevels = children.filter(child => child.role === 'level');
  const showsSubLevels = depth + 1 < fit;
  const hiddenLevels = level && !showsSubLevels ? levelsBelow(index, node.id) : 0;
  return {
    node,
    depth,
    rootLevel,
    columns,
    resizable,
    index,
    model,
    definition,
    selected,
    onToggle,
    onSelect,
    onFocus,
    onShowHidden,
    onDelete,
    editingOf,
    onAdd,
    drag,
    onToggleNotes,
    onGesture,
    readOnly,
    onReveal,
    collapsed,
    level,
    about,
    notes,
    notesOpen,
    entries,
    subLevels,
    showsSubLevels,
    hiddenLevels,
  };
}

/** The id that stands in a level's children for the place a dragged node would be dropped at. */
export const SLOT_ID = '\u0000slot';

/** `shown` with the place a drop into `levelId` shows, where the drop would put the dragged node among them. */
export function withSlot(
  shown: readonly SurfaceNode[],
  hint: DropHint | null,
  levelId: string,
): readonly SurfaceNode[] {
  if (hint === null || hint.drop.into !== levelId) {
    return shown;
  }
  const at = slotIndex(shown, hint);
  return at < 0 ? shown : [...shown.slice(0, at), { ...hint.dragged, id: SLOT_ID }, ...shown.slice(at)];
}
