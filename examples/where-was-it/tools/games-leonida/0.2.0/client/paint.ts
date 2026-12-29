/* The picture of the ground that is laid over its shape: its colors by height, the light on its slopes, a line for every
   50 meters, the sea and the grid of kilometers. */
import { nth } from '../../../../../core/platform/present';
import { TALL, WIDTH } from '../document';
import { COLS, type Ground, ROWS, STEP } from '../model/ground';
import { FOUND, HEIGHTS, LEFT, LINE, type Rgb, SEA, SHORE, SURF } from './colours';

/** The shores as they are, point for point: where a map has them, the picture is finer and its coast follows them. */
export interface Coast {
  readonly coast: readonly number[][];
  readonly ponds: readonly number[][];
}
/* how many points of the picture a step of the sketch is; WIDE and HIGH follow it */
let FINE = 1.6;
let [WIDE, HIGH] = [Math.round(WIDTH * FINE), Math.round(TALL * FINE)];
function finer(fine: number): void {
  FINE = fine;
  [WIDE, HIGH] = [Math.round(WIDTH * FINE), Math.round(TALL * FINE)];
}
/* the rings as one path on the picture */
function traced(context: CanvasRenderingContext2D, rings: readonly number[][]): void {
  context.beginPath();
  for (const ring of rings) {
    for (let at = 0; at < ring.length; at += 2) {
      const [x, y] = [nth(ring, at) * FINE, nth(ring, at + 1) * FINE];
      if (at) {
        context.lineTo(x, y);
      } else {
        context.moveTo(x, y);
      }
    }
    context.closePath();
  }
}
/* where the land is, for every point of the picture: 1 on land, 0 in the water */
function landOf(context: CanvasRenderingContext2D, exact: Coast): Uint8Array {
  context.fillStyle = '#000';
  context.fillRect(0, 0, WIDE, HIGH);
  context.fillStyle = '#fff';
  traced(context, exact.coast);
  context.fill();
  context.fillStyle = '#000';
  traced(context, exact.ponds);
  context.fill();
  const drawn = context.getImageData(0, 0, WIDE, HIGH).data;
  const land = new Uint8Array(WIDE * HIGH);
  for (let at = 0; at < land.length; at++) {
    land[at] = nth(drawn, at * 4) > 127 ? 1 : 0;
  }
  return land;
}
/** How many meters lie between two lines of height, and every which one is thicker. */
const [BETWEEN, THICK] = [50, 5];

const mixed = (from: Rgb, to: Rgb, part: number): Rgb => [
  from[0] + (to[0] - from[0]) * part,
  from[1] + (to[1] - from[1]) * part,
  from[2] + (to[2] - from[2]) * part,
];
function colourAt(meters: number): Rgb {
  let [low, high] = [nth(HEIGHTS, 0), nth(HEIGHTS, HEIGHTS.length - 1)];
  for (let at = 1; at < HEIGHTS.length; at++) {
    if (meters <= nth(HEIGHTS, at)[0]) {
      [low, high] = [nth(HEIGHTS, at - 1), nth(HEIGHTS, at)];
      break;
    }
    low = high;
  }
  const part = high[0] === low[0] ? 0 : Math.max(0, Math.min(1, (meters - low[0]) / (high[0] - low[0])));
  return mixed(low[1], high[1], part);
}
/* the values of the ground at every point of the picture, between the points they were worked out for */
function fine(values: Float32Array): Float32Array {
  const out = new Float32Array(WIDE * HIGH);
  for (let y = 0; y < HIGH; y++) {
    const v = Math.min(ROWS - 1.001, y / FINE / STEP);
    const j = Math.floor(v);
    const b = v - j;
    for (let x = 0; x < WIDE; x++) {
      const u = Math.min(COLS - 1.001, x / FINE / STEP);
      const i = Math.floor(u);
      const a = u - i;
      const at = j * COLS + i;
      out[y * WIDE + x] =
        (nth(values, at) * (1 - a) + nth(values, at + 1) * a) * (1 - b) +
        (nth(values, at + COLS) * (1 - a) + nth(values, at + COLS + 1) * a) * b;
    }
  }
  return out;
}
/** Paints the ground on a canvas, which it makes as large as the picture. */
export function paintGround(ground: Ground, canvas: HTMLCanvasElement, exact?: Coast): void {
  finer(exact ? 2.8 : 1.6);
  canvas.width = WIDE;
  canvas.height = HIGH;
  const context = canvas.getContext('2d');
  if (!context) {
    return;
  }
  const land = exact ? landOf(context, exact) : undefined;
  const picture = context.createImageData(WIDE, HIGH);
  const [meters, shore] = [fine(ground.meters), fine(ground.shore)];
  const km = (1000 / ground.unit) * FINE;
  /* how many meters a point of the picture is wide, for the slope */
  const wide = ground.unit / FINE;
  for (let y = 0; y < HIGH; y++) {
    for (let x = 0; x < WIDE; x++) {
      const at = y * WIDE + x;
      const high = nth(meters, at);
      /* the coast as it is decides what is land; how far the shore is, which is known less finely, only how it glows */
      const dry = land ? (land[at] ? Math.max(0.01, nth(shore, at)) : Math.min(-1.2, nth(shore, at))) : nth(shore, at);
      const [east, south] = [meters[at + 1] ?? high, meters[at + WIDE] ?? high];
      let colour: Rgb;
      if (dry <= 0) {
        const glow = Math.exp(dry / (land ? 9 : 16));
        const ring = 0.5 + 0.5 * Math.cos(dry / 5.5);
        const by = land ? glow * 0.42 : glow * (0.55 + 0.45 * ring);
        colour = mixed(SEA, SURF, by);
        if (dry > -1.1) {
          colour = SHORE;
        }
      } else {
        const base = colourAt(high);
        /* the light comes from the north-west */
        const light = Math.max(-1, Math.min(1, ((high - east + (high - south)) / wide) * 0.9));
        const lit = 1 + light * 0.55;
        const step = Math.floor(high / BETWEEN);
        const lined = step !== Math.floor(east / BETWEEN) || step !== Math.floor(south / BETWEEN);
        const thick = lined && Math.max(step, Math.floor(east / BETWEEN), Math.floor(south / BETWEEN)) % THICK === 0;
        const line = lined ? (thick ? 0.62 : 0.3) : 0;
        const lit0 = (one: number): number => Math.max(0, Math.min(255, one * lit));
        colour = mixed([lit0(base[0]), lit0(base[1]), lit0(base[2])], LINE, line);
      }
      /* the grid of kilometers, faint */
      const grid = x % km < 1 || y % km < 1 ? 0.13 : 0;
      picture.data[at * 4] = colour[0] + (255 - colour[0]) * grid;
      picture.data[at * 4 + 1] = colour[1] + (255 - colour[1]) * grid;
      picture.data[at * 4 + 2] = colour[2] + (255 - colour[2]) * grid;
      picture.data[at * 4 + 3] = 255;
    }
  }
  context.putImageData(picture, 0, 0);
  if (exact) {
    context.strokeStyle = `rgb(${SHORE[0]}, ${SHORE[1]}, ${SHORE[2]})`;
    context.lineWidth = 1.6;
    context.lineJoin = 'round';
    traced(context, [...exact.coast, ...exact.ponds]);
    context.stroke();
  }
}
/** The points of the ground a question is true at, as a picture that lights them and leaves the rest in the dark; one
    value of four for each point of the ground. */
export function paintFound(where: Uint8Array): Uint8Array {
  const out = new Uint8Array(COLS * ROWS * 4);
  for (let cell = 0; cell < where.length; cell++) {
    const [colour, strength] = where[cell] ? [FOUND, 96] : [LEFT, 168];
    /* a picture of data begins with its lowest row, and the ground with its most northern one */
    const row = ROWS - 1 - Math.floor(cell / COLS);
    out.set([...colour, strength], (row * COLS + (cell % COLS)) * 4);
  }
  return out;
}
