import type { VNode } from 'preact';
import { type ColumnEdgeProps, useColumnEdge } from './column-edge';
import { SPLITTER } from '../../../../../../../core/client/portal/tool/kit';

/**
 * The right edge of a column of levels, dragged to change the column's width (DESL section 7.7.1): every box of that
 * depth follows the pointer, and the width is kept when the pointer is let go. A double click gives the column the
 * page's own width again; the arrow keys move the edge by a step, Home gives the page's own width.
 */
export function ColumnEdge(props: ColumnEdgeProps): VNode {
  const { level, columns } = props;
  const { start, width, onPointerDown, onPointerMove, onPointerUp, onKeyDown } = useColumnEdge(props);
  return (
    <span
      class="hs-column-edge"
      role={SPLITTER}
      aria-orientation="vertical"
      aria-label={`Width of column ${level}`}
      aria-valuenow={width}
      aria-valuemin={columns.min}
      aria-valuemax={columns.max}
      title="Drag to change the column's width; double-click for the default"
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        start.current = null;
      }}
      onClick={event => {
        event.stopPropagation();
      }}
      onDblClick={event => {
        event.stopPropagation();
        columns.reset(level);
      }}
      onKeyDown={onKeyDown}
    />
  );
}
