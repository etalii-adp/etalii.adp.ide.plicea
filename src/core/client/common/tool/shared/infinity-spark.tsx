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
import { freshSeed, SIDE, sparkPath, STEPS, TRAIL } from './infinity-spark-path';

/* how long a step of the path is, in milliseconds */
const STEP_MS = 50;
/* how many pieces the line behind the spark is drawn in */
const PIECES = 180;
/* the thinnest a line is drawn, in pixels, however small the spark */
const THINNEST = 0.75;

/* a sparkle that fell off: where it is, how it moves, how big it is, how many steps it has left, how it is turned and
   whether it is a small star or a dot */
interface Sparkle {
  x: number;
  y: number;
  dx: number;
  dy: number;
  size: number;
  left: number;
  turn: number;
  star: boolean;
}

/* how much wider than the line and the spark their border is drawn, in units of the square */
const EDGE = 1.2;

const star = (
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  turn: number,
  waist: number,
  grow: number,
): void => {
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const rr = i % 2 ? r * waist : r;
    const a = turn + (i * Math.PI) / 4;
    g.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
  }
  g.closePath();
  if (grow) {
    g.lineWidth = 2 * grow;
    g.stroke();
  }
  g.fill();
};

const reducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* draws one frame at a step, in the square of SIDE units the canvas is scaled to; grow, where it is more than 0, draws
   everything that much wider, which is how the border is drawn under the frame itself */
function frame(
  g: CanvasRenderingContext2D,
  path: (step: number) => [number, number],
  step: number,
  sparkles: readonly Sparkle[],
  unit: number,
  still: boolean,
  grow = 0,
): void {
  const thin = THINNEST / unit;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (still) {
    /* the whole sign as it is at this step, with the spark resting on it */
    g.lineWidth = Math.max(2.4, thin) + 2 * grow;
    g.beginPath();
    for (let k = 0; k <= 160; k++) {
      const [x, y] = path(step + (k * STEPS) / 40 / 160);
      if (k) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.stroke();
  } else {
    let before = path(step - TRAIL);
    for (let k = PIECES - 1; k >= 0; k--) {
      const q = k / PIECES;
      const now = path(step - TRAIL * q);
      g.lineWidth = Math.max(2 * (2.2 * Math.min(1, (1 - q) / 0.3) + 0.25), thin) + 2 * grow;
      g.beginPath();
      g.moveTo(before[0], before[1]);
      g.lineTo(now[0], now[1]);
      g.stroke();
      before = now;
    }
    for (const one of sparkles) {
      const r = one.size * Math.min(1, one.left / 7);
      if (one.star) star(g, one.x, one.y, r, one.turn, 0.3, grow);
      else {
        g.beginPath();
        g.arc(one.x, one.y, r * 0.4 + grow, 0, 2 * Math.PI);
        g.fill();
      }
    }
  }
  const [x, y] = path(step);
  const twinkle = still ? 1 : 0.5 + 0.5 * Math.sin((step * 2 * Math.PI * 200) / STEPS);
  star(g, x, y, 6.5 + 1.5 * twinkle, (step * 2 * Math.PI * 60) / STEPS, 0.22, grow);
  g.beginPath();
  g.arc(x, y, 2.4 + grow, 0, 2 * Math.PI);
  g.fill();
}

/* moves the sparkles on by a step, drops those that are gone, and lets one or two new ones fall off the spark */
function sparkle(sparkles: Sparkle[], at: [number, number], step: number): Sparkle[] {
  for (const one of sparkles) {
    one.x += one.dx;
    one.y += one.dy;
    one.dy += 0.1;
    one.dx *= 0.95;
    one.left--;
    one.turn += 0.2;
  }
  const kept = sparkles.filter(one => one.left > 0);
  for (let i = step % 3 === 0 ? 2 : 1; i > 0; i--) {
    const a = Math.random() * 2 * Math.PI;
    const speed = 0.3 + Math.random();
    kept.push({
      x: at[0],
      y: at[1],
      dx: Math.cos(a) * speed,
      dy: Math.sin(a) * speed - 0.2,
      size: 1.4 + Math.random() * 1.6,
      left: 7 + Math.floor(Math.random() * 8),
      turn: Math.random(),
      star: Math.random() < 0.7,
    });
  }
  return kept;
}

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
