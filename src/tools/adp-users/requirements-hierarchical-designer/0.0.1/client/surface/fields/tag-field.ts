import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { TableColumn, TableGesture } from '../columns/table-types';
import type { KeyboardEvent } from '../events';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { SurfaceNode, SurfaceOption } from '../../../format/model';
import type { HierarchySurfaceLabelEdit } from '../definition';
import { listColumn, listRaise, lowerAscii as lower, valuesOf } from './list-editing';

/** The class of the field's list, which a press outside it closes. */
export const TAG_FIELD_LIST = 'hs-tag-list';

export interface TagFieldProps {
  /** The label's name, as the nodes' values name it. */
  label: string;
  edit: HierarchySurfaceLabelEdit;
  /** The node whose values these are. */
  node: SurfaceNode;
  /** The label's list: its members in their order, implicit ones included. */
  options: readonly SurfaceOption[];
  /** Every node of the page, whose values say how many carry a member a delete would take from them. */
  nodes: readonly SurfaceNode[];
  /** Whether the list is open; it opens from the values and from the box's control. */
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  /** Whether the values and the list can be changed: false while the document cannot be. */
  canEdit: boolean;
  onGesture: (operation: string, targetId: string, params: Readonly<Record<string, string>>) => unknown;
}

/* what TagField is drawn with (useTagField) */
export interface DrawnTagField {
  words: { list: string; add: string; remove: string };
  values: readonly string[];
  listAt: { x: number; y: number } | null;
  setListAt: Dispatch<StateUpdater<{ x: number; y: number } | null>>;
  ref: RefObject<HTMLDivElement | null>;
  optionOf: (value: string) => SurfaceOption | undefined;
  carries: (option: SurfaceOption) => boolean;
  add: (name: string) => unknown;
  remove: (name: string) => unknown;
  column: TableColumn;
  raise: (gesture: TableGesture) => void;
  onKeyDown: (event: KeyboardEvent) => void;
}

/* what TagField shows and does, for its template */
export function useTagField(props: TagFieldProps): DrawnTagField {
  const { label, edit, node, options, nodes, open, onClose, onGesture } = props;
  const { operations, params, words } = edit;
  const values = valuesOf(node, label);
  const [listAt, setListAt] = useState<{ x: number; y: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const optionOf = (value: string) => options.find(option => lower(option.name) === lower(value));
  const carries = (option: SurfaceOption) => values.some(value => lower(value) === lower(option.name));

  // A press anywhere outside the list closes it, as leaving the table's list editor does: what was picked is written.
  useEffect(() => {
    if (!open) {
      return;
    }
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && ref.current !== null && !ref.current.contains(event.target)) {
        closeRef.current();
      }
    };
    document.addEventListener('pointerdown', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
    };
  }, [open]);

  // Opened under the last box of the page, the list is brought into sight; its search has the focus, as the Knowledge
  // designer's has, so typing searches at once.
  useEffect(() => {
    if (open) {
      ref.current?.querySelector(`.${TAG_FIELD_LIST}`)?.scrollIntoView({ block: 'nearest' });
      ref.current?.querySelector<HTMLInputElement>(`.${TAG_FIELD_LIST} input`)?.focus();
    }
  }, [open]);

  const add = (name: string) => onGesture(operations.add, node.id, { [params.name]: name });
  const remove = (name: string) => onGesture(operations.remove, node.id, { [params.name]: name });

  // The list, as the table's options editor edits a column's: one gesture for each change it raises.
  const column = listColumn(label, words.list, options, nodes);
  const raise = listRaise({ ...operations, add: undefined, params }, options, onGesture);

  // The list keeps its keys: Delete or Enter typed here is not the page's delete or add.
  const onKeyDown = (event: KeyboardEvent) => {
    event.stopPropagation();
  };
  return { words, values, listAt, setListAt, ref, optionOf, carries, add, remove, column, raise, onKeyDown };
}
