/* What the surface of the requirements keeps: the focus, what is selected and folded, and the field that is typed in. */
import {
  type Dispatch,
  type StateUpdater,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'preact/hooks';
import { type HierarchyIndex, ancestorsOf, indexOf, levelsThatFit } from '../../columns/layout';
import type { EntryEditing, EntryTextAttribute, OpenField } from '../../fields/entry-editing';
import { type HeaderPanel, type HierarchySurfaceChord, type HierarchySurfaceProps, isLineId } from '../../surface';
import { type Narrowing, type QueryWord, narrowingOf, parseQuery, queryText, unhiding } from '../../lists/filter-query';
import type { SurfaceModel, SurfaceNode } from '../../../../format/model';
import { type ColumnWidths, useColumnWidths } from '../../columns/column-widths';
import { revealOf } from '../../reveal';
import { addedNode } from '../../boxes/add-control';
import type { HierarchySurfaceDefinition } from '../../definition';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface HierarchyState {
  readonly add: (send: () => unknown) => void;
  readonly onGesture: (operation: string, targetId: string, params: Readonly<Record<string, string>>) => unknown;
  readonly definition: HierarchySurfaceDefinition;
  readonly index: HierarchyIndex;
  readonly model: SurfaceModel;
  readonly setDeleting: Dispatch<StateUpdater<{ nodeId: string; question: string } | null>>;
  readonly selected: string;
  readonly readOnly: boolean;
  readonly onShortcut: ((nodeId: string, chord: HierarchySurfaceChord) => Promise<string>) | undefined;
  readonly focused: string;
  readonly inside: boolean;
  readonly narrowing: Narrowing;
  readonly setFocus: (id: string) => void;
  readonly field: OpenField | null;
  readonly setField: Dispatch<StateUpdater<OpenField | null>>;
  readonly conflict: boolean;
  readonly setConflict: Dispatch<StateUpdater<boolean>>;
  readonly deleting: { nodeId: string; question: string } | null;
  readonly openNotes: string;
  readonly setOpenNotes: Dispatch<StateUpdater<string>>;
  readonly query: string;
  readonly setQuery: Dispatch<StateUpdater<string>>;
  readonly words: QueryWord[];
  readonly pageRef: RefObject<HTMLDivElement | null>;
  readonly candidates: SurfaceNode[];
  readonly rootLevel: number;
  readonly columns: ColumnWidths;
  readonly fit: number;
  readonly showHidden: (id: string) => void;
  readonly closeField: () => void;
  readonly commitField: () => void;
  readonly editingOf: (node: SurfaceNode) => EntryEditing | undefined;
  readonly isCollapsed: (node: SurfaceNode) => boolean;
  readonly toggle: (node: SurfaceNode) => void;
  readonly select: (id: string) => void;
  readonly reveal: (targetId: string) => void;
  readonly panel: HeaderPanel | null;
  readonly setPanel: Dispatch<StateUpdater<HeaderPanel | null>>;
  readonly togglePanel: (kind: HeaderPanel['kind'], from: HTMLElement) => void;
}

/** What the surface of the requirements keeps: the focus, what is selected and folded, and the field that is typed in. */
export function useHierarchyState(props: HierarchySurfaceProps): HierarchyState {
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
      box.scrollIntoView({ block: 'nearest' });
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
  return {
    add,
    onGesture,
    definition,
    index,
    model,
    setDeleting,
    selected,
    readOnly,
    onShortcut,
    focused,
    inside,
    narrowing,
    setFocus,
    field,
    setField,
    conflict,
    setConflict,
    deleting,
    openNotes,
    setOpenNotes,
    query,
    setQuery,
    words,
    pageRef,
    candidates,
    rootLevel,
    columns,
    fit,
    showHidden,
    closeField,
    commitField,
    editingOf,
    isCollapsed,
    toggle,
    select,
    reveal,
    panel,
    setPanel,
    togglePanel,
  };
}
