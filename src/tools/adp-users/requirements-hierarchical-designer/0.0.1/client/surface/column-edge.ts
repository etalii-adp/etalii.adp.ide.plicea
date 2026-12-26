import type { RefObject } from 'preact';
import type { KeyboardEvent, PointerEvent } from './events';
import { useRef } from 'preact/hooks';
import type { ColumnWidths } from './column-widths';

/** How far an arrow key moves a column's edge, in pixels. */
export const STEP = 16;

export interface ColumnEdgeProps {
  /** The depth of the column whose right edge it is, 1 for the top levels. */
  level: number;
  columns: ColumnWidths;
}

/* what ColumnEdge is drawn with (useColumnEdge) */
export interface DrawnColumnEdge {
  start: RefObject<{ x: number; width: number } | null>;
  width: number;
  onPointerDown: (event: PointerEvent<HTMLSpanElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLSpanElement>) => void;
  onPointerUp: (event: PointerEvent<HTMLSpanElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLSpanElement>) => void;
}

/* what ColumnEdge shows and does, for its template */
export function useColumnEdge(props: ColumnEdgeProps): DrawnColumnEdge {
  const { level, columns } = props;
  const start = useRef<{ x: number; width: number } | null>(null);
  const width = columns.widthOf(level);

  const onPointerDown = (event: PointerEvent<HTMLSpanElement>) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    start.current = { x: event.clientX, width };
  };
  const onPointerMove = (event: PointerEvent<HTMLSpanElement>) => {
    if (start.current !== null) {
      columns.preview(level, start.current.width + event.clientX - start.current.x);
    }
  };
  const onPointerUp = (event: PointerEvent<HTMLSpanElement>) => {
    if (start.current !== null) {
      columns.commit(level, start.current.width + event.clientX - start.current.x);
      start.current = null;
    }
  };
  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    const by = event.key === 'ArrowRight' ? STEP : event.key === 'ArrowLeft' ? -STEP : 0;
    if (by !== 0) {
      event.preventDefault();
      event.stopPropagation();
      columns.commit(level, width + by);
    } else if (event.key === 'Home') {
      event.preventDefault();
      event.stopPropagation();
      columns.reset(level);
    }
  };
  return { start, width, onPointerDown, onPointerMove, onPointerUp, onKeyDown };
}
