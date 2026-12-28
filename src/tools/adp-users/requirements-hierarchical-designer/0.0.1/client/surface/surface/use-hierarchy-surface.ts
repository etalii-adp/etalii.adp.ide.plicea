/* What the surface of the requirements does: choosing, dragging, folding and its keys. */
import { type DrawnHierarchySurface, type HeaderPanel, type HierarchySurfaceProps, isLineId } from '../surface';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ancestorsOf, indexOf, levelsThatFit } from '../columns/layout';
import type { EntryEditing, EntryTextAttribute, OpenField } from '../fields/entry-editing';
import { narrowingOf, parseQuery, queryText, unhiding } from '../lists/filter-query';
import type { SurfaceNode } from '../../../format/model';
import { useColumnWidths } from '../columns/column-widths';
import { revealOf } from '../reveal';
import { addedNode } from '../boxes/add-control';
import type { HierarchySurfaceAdd } from '../definition';
import { type EntryDrop, useDragEntry } from '../drag-entry';
import { deleteCount } from '../dialogs/confirm-delete';
import { KEYS, type KeyScope, pressed } from '../../../../../../../core/client/portal/tool/kit';
import { present } from '../../../../../../../core/platform/present';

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
