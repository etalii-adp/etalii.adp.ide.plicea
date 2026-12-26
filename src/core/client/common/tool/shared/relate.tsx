/* Drawing an arrow from one thing to another on a canvas, the same on every one that has the way Relation: a drag from
   a thing draws a curve from it to the pointer, and letting go over another thing makes the arrow; letting go
   elsewhere makes none. An arrow that is selected has its two ends as handles, and a drag of one to another thing
   leads the arrow there, or starts it there, instead. A press that hardly moves is a click on the thing. */
import type { VNode } from 'preact';
import type { Point } from '../../../contract/types';

/* the ends of the arrow that is selected, over what it joins, to drag to another thing; data-end says which */
export const ArrowEnds = ({ ends }: { ends: readonly [Point, Point] }): VNode => (
  <>
    {ends.map((end, i) => (
      <span
        class="cv-end"
        data-end={i ? 'to' : 'from'}
        title={
          i
            ? 'Drag to another item to change where the arrow leads'
            : 'Drag to another item to change where the arrow starts'
        }
        style={`left:${end.x}px;top:${end.y}px`}
      />
    ))}
  </>
);
