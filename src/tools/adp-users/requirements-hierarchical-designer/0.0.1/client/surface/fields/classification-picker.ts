import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { SurfaceNode, SurfaceOption } from '../../../format/model';
import type { HierarchySurfaceLabelPick } from '../definition';
import { lowerAscii, valuesOf } from './list-editing';

/** The class of the picker's list, which a press outside it closes. */
export const PICKER_LIST = 'hs-pick-list';

export interface ClassificationPickerProps {
  /** The label's name, as the nodes' values name it. */
  label: string;
  pick: HierarchySurfaceLabelPick;
  node: SurfaceNode;
  /** The label's list: its members in their order, implicit ones included. */
  options: readonly SurfaceOption[];
  /** Every node of the page, whose values say how many carry a member a delete would clear. */
  nodes: readonly SurfaceNode[];
  /** Whether the value and the list can be changed: false while the document cannot be. */
  canEdit: boolean;
  onGesture: (operation: string, targetId: string, params: Readonly<Record<string, string>>) => unknown;
}

/* what ClassificationPicker is drawn with (useClassificationPicker) */
export interface DrawnClassificationPicker {
  operations: {
    set: string;
    clear: string;
    add: string;
    rename: string;
    recolour: string;
    move: string;
    delete: string;
  };
  params: { value: string; name: string; colour: string; after: string };
  words: { list: string; value: string; clear: string };
  value: string | undefined;
  member: SurfaceOption | undefined;
  open: boolean;
  setOpen: Dispatch<StateUpdater<boolean>>;
  editorAt: { x: number; y: number } | null;
  setEditorAt: Dispatch<StateUpdater<{ x: number; y: number } | null>>;
  ref: RefObject<HTMLSpanElement | null>;
}

/* what ClassificationPicker shows and does, for its template */
export function useClassificationPicker(props: ClassificationPickerProps): DrawnClassificationPicker {
  const { label, pick, node, options } = props;
  const { operations, params, words } = pick;
  const value = valuesOf(node, label)[0];
  const member =
    value === undefined ? undefined : options.find(option => lowerAscii(option.name) === lowerAscii(value));
  const [open, setOpen] = useState(false);
  const [editorAt, setEditorAt] = useState<{ x: number; y: number } | null>(null);
  const ref = useRef<HTMLSpanElement>(null);

  // A press anywhere outside the list closes it; its search has the focus while it is open, so typing searches at once.
  useEffect(() => {
    if (!open) {
      return;
    }
    ref.current?.querySelector(`.${PICKER_LIST}`)?.scrollIntoView({ block: 'nearest' });
    ref.current?.querySelector<HTMLInputElement>(`.${PICKER_LIST} input`)?.focus();
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && ref.current !== null && !ref.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
    };
  }, [open]);
  return { operations, params, words, value, member, open, setOpen, editorAt, setEditorAt, ref };
}
