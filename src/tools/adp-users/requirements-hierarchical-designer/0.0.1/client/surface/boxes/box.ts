import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { HierarchySurfaceLabelEdit } from '../definition';
import type { OpenField } from '../fields/entry-editing';
import type { ReactNode } from '../events';
import { useState } from 'preact/hooks';
import type { PointerPressWiring } from '../pointer-gesture';
import type { SurfaceNode, SurfaceOptionList } from '../../../format/model';
import type { HierarchySurfaceDefinition, HierarchySurfaceLabelDefinition } from '../definition';
import type { EntryEditing } from '../fields/entry-editing';
import type { NoteMark } from './note-mark';

export interface HierarchySurfaceBoxProps {
  node: SurfaceNode;
  definition: HierarchySurfaceDefinition;
  optionLists: readonly SurfaceOptionList[];
  collapsed: boolean;
  selected: boolean;
  notes: NoteMark | null;
  /** Whether the list of its notes is open. */
  notesOpen: boolean;
  onToggleNotes: () => void;
  /** The list of its notes while it is open; absent otherwise. */
  noteList?: ReactNode;
  /** How many levels below this one the page does not show; 0 when they all fit. */
  hiddenLevels: number;
  onToggle: () => void;
  onSelect: () => void;
  /** Makes this node the left edge of the page; absent for an entry. */
  onFocus?: (() => void) | undefined;
  /** Shows the levels below this one that the page does not show; absent for an entry. */
  onShowHidden?: (() => void) | undefined;
  /** Asks to delete this node, with everything in it; absent when the document cannot be changed. */
  onDelete?: (() => void) | undefined;
  /** Its title and description typed in place; absent when the document cannot be changed. */
  editing?: EntryEditing | undefined;
  /** The wiring of the grip it is dragged by; absent when the document cannot be changed. */
  grip?: PointerPressWiring | undefined;
  /** The node of an id, for the boxes of the references in its description. */
  nodeOf: (id: string) => SurfaceNode | undefined;
  /** Shows the node a reference box names (FR-018). */
  onReveal: (id: string) => void;
  /** Where a node dragged over this box would go, or absent. */
  dropHint?: 'into' | 'after' | 'before' | undefined;
  /** Every node of the page, which a label's list counts the carriers of a member among. */
  nodes: readonly SurfaceNode[];
  /** Sends a gesture of a label's field or list; absent when the document cannot be changed. */
  onLabelGesture?:
    ((operation: string, targetId: string, params: Readonly<Record<string, string>>) => unknown) | undefined;
}

/** The class of a label's look: its own, or a tag for a label of many values and a badge for one of one. */
export function lookOf(label: HierarchySurfaceLabelDefinition): string {
  return `hs-look hs-look-${label.look ?? (label.many ? 'tag' : 'badge')}`;
}

/** The colour the option list of `label` gives `value`, matched by name as a person types it. */
export function colourOf(optionLists: readonly SurfaceOptionList[], label: string, value: string): string {
  const options = optionLists.find(list => list.label === label)?.options ?? [];
  const wanted = value.toLowerCase();
  return (
    options.find(option => option.name.toLowerCase() === wanted || option.id.toLowerCase() === wanted)?.colour ??
    'default'
  );
}

/* what HierarchySurfaceBox is drawn with (useHierarchySurfaceBox) */
export interface DrawnHierarchySurfaceBox {
  node: SurfaceNode;
  definition: HierarchySurfaceDefinition;
  optionLists: readonly SurfaceOptionList[];
  collapsed: boolean;
  selected: boolean;
  notes: NoteMark | null;
  notesOpen: boolean;
  onToggleNotes: () => void;
  noteList: ReactNode;
  hiddenLevels: number;
  onToggle: () => void;
  onSelect: () => void;
  onFocus: (() => void) | undefined;
  onShowHidden: (() => void) | undefined;
  onDelete: (() => void) | undefined;
  editing: EntryEditing | undefined;
  grip: PointerPressWiring | undefined;
  dropHint: 'into' | 'before' | 'after' | undefined;
  nodeOf: (id: string) => SurfaceNode | undefined;
  onReveal: (id: string) => void;
  nodes: readonly SurfaceNode[];
  onLabelGesture:
    ((operation: string, targetId: string, params: Readonly<Record<string, string>>) => unknown) | undefined;
  fieldOpen: boolean;
  setFieldOpen: Dispatch<StateUpdater<boolean>>;
  field: HierarchySurfaceLabelDefinition | undefined;
  fieldEdit: HierarchySurfaceLabelEdit | undefined;
  labels: HierarchySurfaceLabelDefinition[];
  text: OpenField | null;
}

/* what HierarchySurfaceBox shows and does, for its template */
export function useHierarchySurfaceBox(props: HierarchySurfaceBoxProps): DrawnHierarchySurfaceBox {
  const {
    node,
    definition,
    optionLists,
    collapsed,
    selected,
    notes,
    notesOpen,
    onToggleNotes,
    noteList,
    hiddenLevels,
    onToggle,
    onSelect,
    onFocus,
    onShowHidden,
    onDelete,
    editing,
    grip,
    dropHint,
    nodeOf,
    onReveal,
    nodes,
    onLabelGesture,
  } = props;
  const [fieldOpen, setFieldOpen] = useState(false);
  const allLabels = definition.labels.filter(label => label.on.includes(node.type));
  // The label of many values the page changes is its field; the others are drawn after it, as they are.
  const field = allLabels.find(label => label.many && label.edit !== undefined);
  const fieldEdit = field?.edit;
  const labels = allLabels.filter(label => label !== field);
  const text = editing?.field ?? null;
  return {
    node,
    definition,
    optionLists,
    collapsed,
    selected,
    notes,
    notesOpen,
    onToggleNotes,
    noteList,
    hiddenLevels,
    onToggle,
    onSelect,
    onFocus,
    onShowHidden,
    onDelete,
    editing,
    grip,
    dropHint,
    nodeOf,
    onReveal,
    nodes,
    onLabelGesture,
    fieldOpen,
    setFieldOpen,
    field,
    fieldEdit,
    labels,
    text,
  };
}
