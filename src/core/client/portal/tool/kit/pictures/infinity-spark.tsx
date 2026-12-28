/* The infinity spark: Plicea's one animated sign that something is being worked on (Peter, 2026-12-17). A spark draws
   an infinity sign whose shape keeps changing, at a steady speed, with a fading line behind it and a few sparkles
   falling off. It is drawn in the colour of its text (currentColor), so a style sheet, or the style or class given to
   it, colours it, and it is drawn at any size, from 16 to 128 pixels and beyond: the line and the spark grow with it.
   Given an edge colour, everything it draws gets a thin border of that colour, as the waiting splash has (Peter,
   2026-12-18).

   Each time it is shown it takes a new seed, so no two appearances change shape in the same way. It draws only while
   it is on the screen and stops when it is taken away; where the person asked for less motion, it holds still. */
import type { VNode } from 'preact';
import { useInfinitySpark } from './infinity-spark';

/* size is the side of the square in pixels; label, where there is one, is what a screen reader says it shows; edge,
   where there is one, is the colour of a thin border around everything it draws */
export const InfinitySpark = (props: {
  size?: number;
  label?: string;
  edge?: string;
  class?: string;
  style?: string;
}): VNode => {
  const { canvas, size, label, className, style } = useInfinitySpark(props);

  return (
    <canvas
      ref={canvas}
      class={'infinity-spark' + (className ? ' ' + className : '')}
      style={`width:${size}px;height:${size}px;${style ?? ''}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : 'true'}
    />
  );
};
