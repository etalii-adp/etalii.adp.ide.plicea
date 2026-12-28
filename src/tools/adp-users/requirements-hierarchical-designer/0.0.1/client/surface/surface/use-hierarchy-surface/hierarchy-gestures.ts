/* Adding, moving and removing requirements on their surface, and its keys and filters. */
import { useCallback, useMemo } from 'preact/hooks';
import type { HierarchySurfaceAdd, HierarchySurfaceFilters } from '../../definition';
import type { SurfaceNode } from '../../../../format/model';
import { type DragEntry, type EntryDrop, useDragEntry } from '../../drag-entry';
import { deleteCount } from '../../dialogs/confirm-delete';
import { KEYS, type KeyScope, pressed } from '../../../../../../../../core/client/portal/tool/kit';
import { present } from '../../../../../../../../core/platform/present';
import { ancestorsOf } from '../../columns/layout';
import type { HierarchyState } from './hierarchy-state';

/** What the other parts of the page take from here. */
export interface HierarchyGestures {
  readonly addTo: (levelId: string, what: HierarchySurfaceAdd) => void;
  readonly drag: DragEntry;
  readonly remove: (node: SurfaceNode, ask?: boolean) => void;
  readonly keys: KeyScope;
  readonly roots: SurfaceNode[];
  readonly entries: SurfaceNode[];
  readonly filters: HierarchySurfaceFilters | undefined;
  readonly sortKeys: Array<{ key: string; label: string }>;
  readonly trail: SurfaceNode[];
}

/** Adding, moving and removing requirements on their surface, and its keys and filters. */
export function useHierarchyGestures({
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
}: HierarchyState): HierarchyGestures {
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
  return { addTo, drag, remove, keys, roots, entries, filters, sortKeys, trail };
}
