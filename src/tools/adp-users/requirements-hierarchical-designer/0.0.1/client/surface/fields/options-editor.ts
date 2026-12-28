import type { RefObject } from 'preact';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { PointerGesture } from '../pointer-gesture';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { CSSProperties, HTMLAttributes } from '../events';
import { usePointerGesture } from '../pointer-gesture';
import type { TableGesture } from '../columns/table-types';
import type { TableColumn, TableOption } from '../columns/table-types';
import { dropIndex } from '../columns/table-types';

/** The setting a column says under how many rows have one of its options. */
export const USES_PREFIX = 'uses:';

/** How near the window's left edge the panel may stand, in pixels. */
export const PANEL_MARGIN = 8;

export interface OptionsEditorProps {
  /** The column whose options are edited. */
  column: TableColumn;
  /** Where the panel stands, in the window: under the column's header. */
  position: { x: number; y: number };
  raise: (gesture: TableGesture) => void;
  onClose: () => void;
  /** Whether a new option can be added from the panel; true for a column, whose options are made here. */
  addable?: boolean;
  /** What deleting an option some rows have asks, for the option and how many have it; the table's words when absent. */
  deleteQuestion?: (option: TableOption, uses: number) => string;
}

/* what OptionsEditor is drawn with (useOptionsEditor) */
export interface DrawnOptionsEditor {
  panelRef: RefObject<HTMLDivElement | null>;
  adding: string;
  setAdding: Dispatch<StateUpdater<string>>;
  listRef: RefObject<HTMLUListElement | null>;
  moving: { from: number; to: number; dy: number; step: number } | null;
  drag: PointerGesture<TableOption>;
  shiftOf: (index: number) => CSSProperties | undefined;
  add: () => void;
}

/* what OptionsEditor shows and does, for its template */
export function useOptionsEditor(props: OptionsEditorProps): DrawnOptionsEditor {
  const { column, raise, onClose } = props;
  const panelRef = useRef<HTMLDivElement>(null);
  const [adding, setAdding] = useState('');
  const listRef = useRef<HTMLUListElement>(null);
  // The option being dragged, how far, and the place it would be dropped at, while a drag lasts.
  const [moving, setMoving] = useState<{ from: number; to: number; dy: number; step: number } | null>(null);

  /** Where an option dragged `dy` pixels from its line would go, and how far apart the lines stand; null without its line. */
  const placeOf = (option: TableOption, dy: number) => {
    // Where the lines stand in the list, which the shifts a drag shows leave alone, unlike their place on the screen.
    const lines = Array.from(listRef.current?.querySelectorAll<HTMLElement>(':scope > li') ?? [], line => ({
      left: line.offsetTop,
      right: line.offsetTop + line.offsetHeight,
    }));
    const from = column.options.findIndex(candidate => candidate.id === option.id);
    const line = lines[from];
    if (line === undefined) {
      return null;
    }
    const next = lines[from + 1] ?? lines[from - 1];
    const step = next === undefined ? line.right - line.left : Math.abs(next.left - line.left);
    return { from, to: dropIndex(from, (line.left + line.right) / 2 + dy, lines), dy, step };
  };

  // An option is put in its place by dragging its handle: one gesture, when the drag ends, as a sort's is. While it is
  // dragged, it follows the pointer and the others make way for it, as the list would stand once it is dropped.
  const drag = usePointerGesture<TableOption>({
    onPress: () => {
      /* nothing to do */
    },
    onDragMove: (option, _dx, dy) => {
      setMoving(placeOf(option, dy));
    },
    onDragEnd: (option, _dx, dy) => {
      setMoving(null);
      const place = placeOf(option, dy);
      if (place !== null && place.to !== place.from) {
        raise({ kind: 'moveOption', columnId: column.id, targetId: option.id, index: place.to });
      }
    },
    onDragAbandon: () => {
      setMoving(null);
    },
  });

  /** How a line stands while an option is dragged: the dragged one under the pointer, the ones it passed a line further. */
  const shiftOf = (index: number): CSSProperties | undefined => {
    if (moving === null) {
      return undefined;
    }
    const { from, to, dy, step } = moving;
    if (index === from) {
      return { transform: `translateY(${dy}px)`, zIndex: '1', position: 'relative' };
    }
    const shift =
      from < to && index > from && index <= to ? -step : from > to && index >= to && index < from ? step : 0;
    return { transform: `translateY(${shift}px)`, transition: 'transform 0.12s ease' };
  };

  // Leaving the panel - a press anywhere else, or Escape - closes it.
  useEffect(() => {
    const onPress = (event: PointerEvent) => {
      if (panelRef.current !== null && event.target instanceof Node && !panelRef.current.contains(event.target)) {
        onClose();
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('pointerdown', onPress);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPress);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const add = () => {
    const name = adding.trim();
    if (name !== '') {
      raise({ kind: 'addOption', columnId: column.id, values: [name] });
      setAdding('');
    }
  };
  return { panelRef, adding, setAdding, listRef, moving, drag, shiftOf, add };
}

export interface OptionLineProps {
  column: TableColumn;
  option: TableOption;
  /** What makes the line's handle start a drag of it. */
  handle: HTMLAttributes<HTMLElement>;
  index: number;
  count: number;
  raise: (gesture: TableGesture) => void;
  deleteQuestion: (option: TableOption, uses: number) => string;
  /** Where it stands while an option is dragged. */
  style?: CSSProperties | undefined;
  /** Whether it is the option being dragged. */
  dragging: boolean;
}

/** What deleting an option of a table's column asks. */
export function tableDeleteQuestion(_option: TableOption, uses: number): string {
  return uses === 1
    ? '1 row has this option. Deleting it clears that value.'
    : `${uses} rows have this option. Deleting it clears those values.`;
}

/* what OptionLine shows and does, for its template */
export function useOptionLine(props: OptionLineProps): {
  name: string;
  setName: Dispatch<StateUpdater<string>>;
  rename: () => void;
  move: (to: number) => void;
  uses: number;
  asking: boolean;
  setAsking: Dispatch<StateUpdater<boolean>>;
  remove: () => void;
} {
  const { column, option, raise } = props;
  const [name, setName] = useState(option.name);

  // The model's name is the truth: a rename that was refused, or made elsewhere, shows here.
  useEffect(() => {
    setName(option.name);
  }, [option.name]);

  const rename = () => {
    const next = name.trim();
    if (next === '' || next === option.name) {
      setName(option.name);
      return;
    }
    raise({ kind: 'renameOption', columnId: column.id, targetId: option.id, values: [next] });
  };

  const move = (to: number) => {
    raise({ kind: 'moveOption', columnId: column.id, targetId: option.id, index: to });
  };

  // How many rows have the option, as the column says it; nothing said is none.
  const uses = Number(column.settings[`${USES_PREFIX}${option.id}`] ?? '0') || 0;
  const [asking, setAsking] = useState(false);
  const remove = () => {
    setAsking(false);
    raise({ kind: 'deleteOption', columnId: column.id, targetId: option.id });
  };
  return { name, setName, rename, move, uses, asking, setAsking, remove };
}
