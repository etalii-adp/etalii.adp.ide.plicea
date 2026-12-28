/* What one requirement on the surface does. */
import type { SurfaceModel, SurfaceNode } from '../../../format/model';
import type { ColumnWidths } from '../columns/column-widths';
import { type HierarchyIndex, descendantsOf, levelsBelow } from '../columns/layout';
import type { HierarchySurfaceAdd, HierarchySurfaceDefinition } from '../definition';
import type { EntryEditing } from '../fields/entry-editing';
import { type DragEntry, type DropHint, slotIndex } from '../drag-entry';
import type { HierarchySurfaceProps } from '../surface';
import type { Narrowing } from '../lists/filter-query';
import { type NoteMark, noteMarkOf } from '../boxes/note-mark';
import { useMemo } from 'preact/hooks';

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
  onDelete?: ((node: SurfaceNode) => void) | undefined;
  editingOf: (node: SurfaceNode) => EntryEditing | undefined;
  /** Adds into a level by one of its controls; absent when the document cannot be changed. */
  onAdd?: ((levelId: string, what: HierarchySurfaceAdd) => void) | undefined;
  /** Dragging a node by its grip; absent when the document cannot be changed. */
  drag?: DragEntry | undefined;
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
