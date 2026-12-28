import type { SurfaceModel, SurfaceNode } from '../../format/model';
import type { HierarchySurfaceAdd, HierarchySurfaceDefinition, HierarchySurfaceFilters } from './definition';
import type { HierarchyIndex } from './columns/layout';
import type { EntryEditing, OpenField } from './fields/entry-editing';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { Narrowing, QueryWord } from './lists/filter-query';
import type { RefObject } from 'preact';
import type { ColumnWidths } from './columns/column-widths';
import type { DragEntry } from './drag-entry';
import type { KeyScope } from '../../../../../../core/client/portal/tool/kit';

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
