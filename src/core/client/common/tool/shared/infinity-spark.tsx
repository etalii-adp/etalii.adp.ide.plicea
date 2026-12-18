/* The infinity spark: Plicea's one animated sign that something is being worked on (Peter, 2026-12-17). A spark draws
   an infinity sign whose shape keeps changing, at a steady speed, with a fading line behind it and a few sparkles
   falling off. It is drawn in the colour of its text (currentColor), so a style sheet, or the style or class given to
   it, colours it, and it is drawn at any size, from 16 to 128 pixels and beyond: the line and the spark grow with it.
   Given an edge colour, everything it draws gets a thin border of that colour, as the waiting splash has (Peter,
   2026-12-18).

   Each time it is shown it takes a new seed, so no two appearances change shape in the same way. It draws only while
   it is on the screen and stops when it is taken away; where the person asked for less motion, it holds still. */
import type { VNode } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { freshSeed, SIDE, sparkPath } from './infinity-spark-path';
import { STEP_MS, type Sparkle, EDGE, reducedMotion, frame, sparkle } from './infinity-spark';

/* size is the side of the square in pixels; label, where there is one, is what a screen reader says it shows; edge,
   where there is one, is the colour of a thin border around everything it draws */
export const InfinitySpark = ({
  size = 32,
  label,
  edge,
  class: className,
  style,
}: {
  size?: number;
  label?: string;
  edge?: string;
  class?: string;
  style?: string;
}): VNode => {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    const g = element?.getContext('2d');
    if (!element || !g) return;
    const path = sparkPath(freshSeed());
    const still = reducedMotion();
    let sparkles: Sparkle[] = [];
    let ran = 0;
    let lastStep = -1;
    let started = 0;
    let request = 0;
    let shown = true;
    const scale = (): number => {
      const ratio = (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1;
      const pixels = Math.max(1, Math.round(size * ratio));
      if (element.width !== pixels) element.width = element.height = pixels;
      g.setTransform(pixels / SIDE, 0, 0, pixels / SIDE, 0, 0);
      return size / SIDE;
    };
    /* the border first, under it, then the frame itself in the colour of its text */
    const draw = (step: number, still: boolean): void => {
      const unit = scale();
      g.clearRect(0, 0, SIDE, SIDE);
      if (edge) {
        g.fillStyle = g.strokeStyle = edge;
        frame(g, path, step, still ? [] : sparkles, unit, still, EDGE);
      }
      g.fillStyle = g.strokeStyle = getComputedStyle(element).color;
      frame(g, path, step, still ? [] : sparkles, unit, still);
    };
    const tick = (now: number): void => {
      request = 0;
      if (!started) started = now - ran * STEP_MS;
      const step = (now - started) / STEP_MS;
      ran = step;
      if (Math.floor(step) !== lastStep) {
        lastStep = Math.floor(step);
        sparkles = sparkle(sparkles, path(step), lastStep);
      }
      draw(step, false);
      if (shown) request = requestAnimationFrame(tick);
    };
    if (still) {
      draw(0, true);
      return;
    }
    /* draws only while it can be seen: off the screen, or in a part that is hidden, it waits, and goes on from where it
       was */
    const watch =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(entries => {
            shown = entries.some(entry => entry.isIntersecting);
            if (shown && !request) {
              started = 0;
              request = requestAnimationFrame(tick);
            }
            if (!shown && request) {
              cancelAnimationFrame(request);
              request = 0;
            }
          })
        : null;
    watch?.observe(element);
    request = requestAnimationFrame(tick);
    return () => {
      shown = false;
      watch?.disconnect();
      if (request) cancelAnimationFrame(request);
    };
  }, [size, edge]);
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
