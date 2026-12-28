/* The path of the infinity spark (Peter, 2026-12-17, option B): a spark draws an infinity sign whose shape keeps
   changing, at a steady speed, and never comes back to a shape it had. The shape is the lemniscate of Bernoulli, walked
   at a constant speed along its length, deformed by sums of slow sine waves whose frequencies have no common rhythm. A
   seed picks the waves, so every seed draws its own sequence of shapes.

   Everything here is in a square of 128 units with the middle at 64, 64; the component scales it to its size. Time is
   counted in steps of 50 ms, as the frames of the GIF the animation was first made as. */
import { nth } from '../../../../../platform/present';

/* the steps after which the deformations come round again, the laps the spark goes in that time, and how many steps
   the line behind the spark is long */
export const STEPS = 1600;
const LAPS = 40;
export const TRAIL = 36;
/* the side of the square everything is drawn in, and how far from its middle the path may reach */
export const SIDE = 128;
const REACH = 55;

/* the lemniscate, as points close enough together to be walked by length */
const SAMPLES = 2000;
const curve: Array<[number, number]> = [];
const along: number[] = [0];
for (let i = 0; i <= SAMPLES; i++) {
  const s = Math.PI / 2 + (2 * Math.PI * i) / SAMPLES;
  const d = 1 + Math.sin(s) ** 2;
  curve.push([Math.cos(s) / d, (Math.sin(s) * Math.cos(s)) / d]);
}
for (let i = 0; i < SAMPLES; i++) {
  along.push(
    nth(along, i) + Math.hypot(nth(curve, i + 1)[0] - nth(curve, i)[0], nth(curve, i + 1)[1] - nth(curve, i)[1]),
  );
}
const LENGTH = nth(along, SAMPLES);

/* the point of the lemniscate at a part of its length, 0 to 1 */
const onCurve = (part: number): [number, number] => {
  const at = (((part % 1) + 1) % 1) * LENGTH;
  let lo = 0;
  let hi = SAMPLES;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (nth(along, mid) <= at) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const f = (at - nth(along, lo)) / (nth(along, lo + 1) - nth(along, lo));
  return [
    nth(curve, lo)[0] + (nth(curve, lo + 1)[0] - nth(curve, lo)[0]) * f,
    nth(curve, lo)[1] + (nth(curve, lo + 1)[1] - nth(curve, lo)[1]) * f,
  ];
};

/* a few sine waves: their amplitude, frequency and phase */
type Waves = ReadonlyArray<readonly [number, number, number]>;
const sum = (waves: Waves, angle: number): number =>
  waves.reduce((total, [amplitude, frequency, phase]) => total + amplitude * Math.sin(frequency * angle + phase), 0);

const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61];

/* a seed for a new appearance: any whole number from 1 to 2147483646 */
export const freshSeed = (): number => 1 + Math.floor(Math.random() * 2147483646);

/* where the spark is at a step, for a seed: a point of the square of SIDE units */
export function sparkPath(seed: number): (step: number) => [number, number] {
  let state = Math.max(1, Math.floor(Math.abs(seed)) % 2147483647);
  const random = (): number => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  let prime = 0;
  /* three waves of different frequencies, slightly off whole numbers (by the fractions of square roots of primes), so
     that no two of them, and no two deformations, line up again */
  const waves = (amplitude: number): Waves => {
    const frequencies: number[] = [];
    while (frequencies.length < 3) {
      const one = 7 + Math.floor(random() * 26);
      if (!frequencies.includes(one)) {
        frequencies.push(one);
      }
    }
    const weights = frequencies.map(() => 0.5 + random() * 0.5);
    const total = weights.reduce((a, b) => a + b, 0);
    return frequencies.map((frequency, i) => [
      (amplitude * nth(weights, i)) / total,
      frequency * (1 + 0.13 * (Math.sqrt(nth(PRIMES, prime++ % PRIMES.length)) % 1)),
      random() * 2 * Math.PI,
    ]);
  };
  const lopsided = waves(0.3);
  const wide = waves(0.12);
  const high = waves(0.3);
  const skew = waves(0.3);
  const turn = waves(0.55);
  const ripple = waves(0.06);
  const rippleCount = 30 + Math.floor(random() * 30);

  const raw = (step: number): [number, number] => {
    const angle = (2 * Math.PI * step) / STEPS;
    let [x, y] = onCurve((LAPS * step) / STEPS);
    x *= 1 + sum(lopsided, angle) * x;
    y = y * (0.5 + sum(high, angle)) * 2.2;
    y += sum(skew, angle) * x;
    const w = sum(ripple, angle) * Math.sin(((2 * Math.PI * LAPS * step) / STEPS) * 3 + angle * rippleCount);
    x *= (0.9 + sum(wide, angle)) * (1 + w);
    y *= 1 + w;
    const r = sum(turn, angle);
    const c = Math.cos(r);
    const s = Math.sin(r);
    return [x * c - y * s, x * s + y * c];
  };
  /* the furthest the path reaches, so that it fills the square without leaving it */
  let furthest = 0;
  for (let step = 0; step < STEPS; step += 0.5) {
    const [x, y] = raw(step);
    furthest = Math.max(furthest, Math.abs(x), Math.abs(y));
  }
  const scale = REACH / furthest;
  return step => {
    const [x, y] = raw(step);
    return [SIDE / 2 + scale * x, SIDE / 2 + scale * y];
  };
}
