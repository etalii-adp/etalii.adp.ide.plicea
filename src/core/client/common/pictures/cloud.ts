/* A cloud of points in space that is one picture from the front and another from the side. Each point keeps its height;
   its place from left to right is the first picture, and its depth is the next one. Turning the cloud a quarter brings
   the next picture to the front, so nothing is redrawn: the same points are only looked at from somewhere else. */
import type { Stroke } from './shapes';
import { nth, present } from '../../../platform/present';

export type Rgb = number[];
/* one colour per picture, and the accent one point in nine takes */
export interface CloudColours {
  views: Rgb[];
  accent: Rgb;
}
export interface Cloud {
  /* the picture in front, or the one the cloud is turning to */
  index: number;
  /* called when the cloud starts turning to another picture */
  onturn: ((index: number) => void) | null;
  /* how far the picture in front is through its time, from 0 to 1; 0 once the cloud was turned by hand */
  progress: number;
  /* turns to a picture; byHand is the visitor's choice: the chosen picture's time starts again, even when it already shows,
     and the cloud goes on turning by itself from there */
  show: (index: number, byHand?: boolean) => void;
  /* stops drawing and listening, for a cloud on a part of a page that goes away, such as a dialog */
  stop: () => void;
}

/* dots along the strokes of a picture, n of them, ordered from top to bottom so that a point keeps roughly its height
   from one picture to the next */
function cloudPoints(strokes: Stroke[], n: number): Float32Array {
  let seed = 20261127;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const len = strokes.map(stroke => Math.hypot(stroke[2] - stroke[0], stroke[3] - stroke[1]) * stroke[4]);
  const total = len.reduce((a, b) => a + b, 0);
  const pts: Array<[x: number, y: number, order: number]> = [];
  strokes.forEach((stroke, i) => {
    const k = Math.max(2, Math.round((n * nth(len, i)) / total));
    for (let j = 0; j < k; j++) {
      const t = (j + 0.2 + 0.6 * rnd()) / k;
      pts.push([stroke[0] + (stroke[2] - stroke[0]) * t, stroke[1] + (stroke[3] - stroke[1]) * t, rnd()]);
    }
  });
  /* the picture sits in the middle of the cloud */
  const mid = (k: 0 | 1) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const q of pts) {
      lo = Math.min(lo, q[k]);
      hi = Math.max(hi, q[k]);
    }
    return (lo + hi) / 2;
  };
  const mx = mid(0);
  const my = mid(1);
  pts.forEach(q => {
    q[0] -= mx;
    q[1] -= my;
  });
  while (pts.length > n) {
    pts.splice(Math.floor(rnd() * pts.length), 1);
  }
  while (pts.length < n) {
    const p = nth(pts, Math.floor(rnd() * pts.length));
    pts.push([p[0], p[1], rnd()]);
  }
  pts.sort((p, q) => p[1] - q[1] || p[2] - q[2]);
  const out = new Float32Array(n * 2);
  pts.forEach((p, i) => {
    out[i * 2] = p[0];
    out[i * 2 + 1] = p[1];
  });
  return out;
}

/* colours that were read from a style sheet that has arrived: three numbers each */
const known = (c: CloudColours): boolean =>
  [...c.views, c.accent].every(rgb => rgb.length === 3 && rgb.every(Number.isFinite));

/* draws pictures[0] on the canvas and keeps it moving. colours() is asked again whenever the theme changes, and once a
   second besides: a browser may run this before the style sheets are in, on a first visit, and then the colours are not
   there yet and the canvas has no place. Nothing is drawn or sized until they are. */
export function makeCloud(
  canvas: HTMLCanvasElement,
  pictures: Stroke[][],
  colours: () => CloudColours,
  /* how long a picture stays in front before the cloud turns by itself, in milliseconds */
  hold = 3200,
  /* how many points: fewer for a small cloud, whose points would otherwise run together */
  points = innerWidth < 700 ? 1500 : 2600,
): Cloud {
  const N = points;
  const P = pictures.map(picture => cloudPoints(picture, N));
  const context = present(canvas.getContext('2d'), "canvas.getContext('2d')");
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const depth = new Float32Array(N);
  const tone = new Uint8Array(N);
  let at = 0;
  let to = 0;
  let p = 1;
  let z0 = depth;
  let W = 0;
  let H = 0;
  let U = 1;
  let yaw = 0;
  let pitch = 0;
  let yawTo = 0;
  let pitchTo = 0;
  let held = 0;
  let last = 0;
  const auto = !still;
  let col = colours();
  let styled = known(col);
  let asked = 0;
  let stopped = false;
  for (let i = 0; i < N; i++) {
    depth[i] = present(nth(P, 1)[i * 2], 'P[1][i * 2]');
    tone[i] = i % 9 === 0 ? 1 : 0;
  }
  const api: Cloud = {
    index: 0,
    onturn: null,
    progress: 0,
    show(i, byHand) {
      if (byHand && i === to && p === 1) {
        held = 0;
      }
      if (i === to || p < 1) {
        return;
      }
      to = i;
      p = 0;
      z0 = Float32Array.from(depth);
      api.index = i;
      api.onturn?.(i);
      if (still) {
        p = 1;
        land();
      }
    },
    stop() {
      stopped = true;
      removeEventListener('resize', size);
      removeEventListener('pointermove', nudge);
      resized.disconnect();
      dark.removeEventListener('change', look);
      themes.disconnect();
    },
  };
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function land(): void {
    for (let i = 0; i < N; i++) {
      depth[i] = -present(nth(P, at)[i * 2], 'P[at][i * 2]');
    }
    at = to;
    held = 0;
  }
  function size(): void {
    /* without its style sheet the canvas is as large as its own width and height say, and following that would grow it
       without end */
    if (!styled) {
      return;
    }
    /* its size on the page, whatever the page is turned or scaled by while it comes in */
    const d = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * d);
    canvas.height = Math.round(H * d);
    context.setTransform(d, 0, 0, d, 0, 0);
    U = Math.min(W / 3.7, H / 2.25);
  }
  /* asks for the colours again, and takes them when the style sheet gave them */
  function look(): void {
    const c = colours();
    if (!known(c)) {
      return;
    }
    col = c;
    if (!styled) {
      styled = true;
      size();
    }
  }
  const mix = (a: Rgb, b: Rgb, t: number) => `rgb(${a.map((v, i) => Math.round(v + (nth(b, i) - v) * t)).join(',')})`;
  function frame(now: number): void {
    if (stopped) {
      return;
    }
    const dt = Math.min(50, now - last || 16);
    last = now;
    if (p < 1) {
      p = Math.min(1, p + dt / 1500);
      if (p === 1) {
        land();
      }
    } else {
      held += dt;
      const next = nth(P, (at + 1) % P.length);
      for (let i = 0; i < N; i++) {
        depth[i] = nth(depth, i) + (present(next[i * 2], 'next[i * 2]') - nth(depth, i)) * Math.min(1, dt * 0.004);
      }
      if (auto && held > hold) {
        api.show((at + 1) % P.length);
      }
    }
    api.progress = auto && p === 1 ? Math.min(1, held / hold) : 0;
    /* a nudge from the pointer rocks the cloud, and it settles back into the picture */
    yawTo *= Math.pow(0.9, dt / 16);
    pitchTo *= Math.pow(0.9, dt / 16);
    yaw += (yawTo - yaw) * 0.12;
    pitch += (pitchTo - pitch) * 0.12;
    const e = p < 1 ? ease(p) : 0;
    const A = nth(P, at);
    const B = nth(P, to);
    const th = (e * Math.PI) / 2;
    const cs = Math.cos(th);
    const sn = Math.sin(th);
    const sway = still ? 0 : 0.012 * Math.sin(now / 1700);
    const cy = Math.cos(yaw + sway);
    const sy = Math.sin(yaw + sway);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const lens = Math.sin(Math.PI * e) * 0.11;
    if (!styled || now - asked > 1000) {
      look();
      asked = now;
    }
    if (!styled) {
      requestAnimationFrame(frame);
      return;
    }
    context.clearRect(0, 0, W, H);
    /* most points take the picture's colour, one in nine the accent */
    const paint = [mix(nth(col.views, at), nth(col.views, to), e), mix(col.accent, col.accent, 0)];
    for (let band = 0; band < 3; band++) {
      for (let t = 0; t < 2; t++) {
        context.fillStyle = nth(paint, t);
        context.globalAlpha = nth([0.45, 0.75, 1], band);
        const sz = nth([1.4, 1.9, 2.4], band) + (t ? 0.4 : 0);
        for (let i = 0; i < N; i++) {
          if (tone[i] !== t) {
            continue;
          }
          const xa = present(A[i * 2], 'A[i * 2]');
          const ya = present(A[i * 2 + 1], 'A[i * 2 + 1]');
          let x = xa;
          let y = ya;
          let z = nth(depth, i);
          if (p < 1) {
            const zb = nth(z0, i) + (present(B[i * 2], 'B[i * 2]') - nth(z0, i)) * e;
            x = xa * cs + zb * sn;
            z = -xa * sn + zb * cs;
            y = ya + (present(B[i * 2 + 1], 'B[i * 2 + 1]') - ya) * e;
            x *= 1 + z * lens;
            y *= 1 + z * lens;
          }
          const x2 = x * cy + z * sy;
          const z2 = -x * sy + z * cy;
          const y2 = y * cp - z2 * sp;
          const z3 = y * sp + z2 * cp;
          if ((z3 < -0.45 ? 0 : z3 < 0.5 ? 1 : 2) !== band) {
            continue;
          }
          context.fillRect(W / 2 + x2 * U - sz / 2, H / 2 + y2 * U - sz / 2, sz, sz);
        }
      }
    }
    context.globalAlpha = 1;
    requestAnimationFrame(frame);
  }
  function nudge(event: PointerEvent): void {
    if (still) {
      return;
    }
    yawTo = Math.max(-0.5, Math.min(0.5, yawTo + (event.movementX || 0) * 0.0016));
    pitchTo = Math.max(-0.3, Math.min(0.3, pitchTo + (event.movementY || 0) * 0.0012));
  }
  addEventListener('resize', size);
  /* the canvas takes its size from the style sheet, which may arrive after this has started */
  const resized = new ResizeObserver(size);
  resized.observe(canvas);
  addEventListener('pointermove', nudge);
  const dark = matchMedia('(prefers-color-scheme: dark)');
  dark.addEventListener('change', look);
  const themes = new MutationObserver(look);
  themes.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  size();
  requestAnimationFrame(frame);
  return api;
}
