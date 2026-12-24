import type { VNode } from 'preact';
import { useRuler } from './ruler';

/* The ruler of time under the diagram, which stays at the bottom of its room: the months from first on, each so wide,
   where at says how far across a month is. A January says its year. The ruler is as wide as its diagram is zoomed, and
   as high and as readable as it always is. */
export const Ruler = (props: { first: number; count: number; at: (month: number) => number; width: number }): VNode => {
  const { zoom, every, first, count, at, width } = useRuler(props);

  return (
    <div class="km-ruler" style={`width:${width * zoom}px`}>
      {Array.from({ length: count }, (_, i) => first + i).map(month =>
        month % 12 || Math.floor(month / 12) % every ? (
          ''
        ) : (
          <span key={month} class="y" style={`left:${at(month) * zoom}px`}>
            <b>{Math.floor(month / 12)}</b>
          </span>
        ),
      )}
    </div>
  );
};
