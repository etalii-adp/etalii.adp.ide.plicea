/* The number lines and the time lines of a chart: round numbers to draw its grid at, from what it shows. */
export interface Scale {
  readonly from: number;
  readonly to: number;
  readonly ticks: readonly number[];
}
const roundStep = (rough: number): number => {
  const power = 10 ** Math.floor(Math.log10(rough));
  const part = rough / power;
  return (part <= 1 ? 1 : part <= 2 ? 2 : part <= 2.5 ? 2.5 : part <= 5 ? 5 : 10) * power;
};
const tidy = (value: number): number => Number(value.toPrecision(12));
/** The scale of some amounts: from a round number to a round number, through 0 where zero is asked, or as far as the
    report says. */
export function scaleOf(
  values: readonly number[],
  { min, max, zero, steps = 5 }: { min?: number; max?: number; zero?: boolean; steps?: number } = {},
): Scale {
  let low = min ?? Math.min(...values, ...(zero ? [0] : []));
  let high = max ?? Math.max(...values, ...(zero ? [0] : []));
  if (!Number.isFinite(low) || !Number.isFinite(high)) {
    [low, high] = [min ?? 0, max ?? (min ?? 0) + 1];
  }
  if (high <= low) {
    const room = Math.abs(low) || 1;
    high = max !== undefined && max > low ? max : low + room;
    low = min ?? (zero && low >= 0 ? 0 : low - (zero ? 0 : room));
  }
  const step = roundStep((high - low) / steps);
  const from = min ?? tidy(Math.floor(low / step + 1e-9) * step);
  const to = max ?? tidy(Math.ceil(high / step - 1e-9) * step);
  const ticks: number[] = [];
  for (let at = Math.ceil(from / step - 1e-9); at * step <= to + step * 1e-9; at++) {
    ticks.push(tidy(at * step));
  }
  return { from, to, ticks };
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/* the steps of a time line, each with the pattern its dates are written in */
const STEPS: ReadonlyArray<readonly [step: number, format: string]> = [
  [60_000, 'HH:mm'],
  [5 * 60_000, 'HH:mm'],
  [15 * 60_000, 'HH:mm'],
  [HOUR, 'HH:mm'],
  [3 * HOUR, 'HH:mm'],
  [6 * HOUR, 'd MMM HH:mm'],
  [DAY, 'd MMM'],
  [2 * DAY, 'd MMM'],
  [7 * DAY, 'd MMM'],
  [14 * DAY, 'd MMM'],
];
const MONTHS: ReadonlyArray<readonly [months: number, format: string]> = [
  [1, 'MMM yyyy'],
  [3, 'MMM yyyy'],
  [6, 'MMM yyyy'],
  [12, 'yyyy'],
  [24, 'yyyy'],
  [60, 'yyyy'],
  [120, 'yyyy'],
];
/** The scale of some dates, as numbers, from the first to the last, with the pattern its steps are written in. */
export function timeOf(values: readonly number[], steps = 6): Scale & { readonly format: string } {
  const from = Math.min(...values);
  const last = Math.max(...values);
  if (!Number.isFinite(from) || !Number.isFinite(last)) {
    return { from: 0, to: 1, ticks: [], format: '' };
  }
  const to = last > from ? last : from + DAY;
  const span = to - from;
  const short = STEPS.find(([step]) => span / step <= steps);
  const ticks: number[] = [];
  if (short) {
    const [step, format] = short;
    for (let at = Math.ceil(from / step) * step; at <= to; at += step) {
      ticks.push(at);
    }
    return { from, to, ticks, format };
  }
  const [months, format] = MONTHS.find(([count]) => span / (count * 30.4 * DAY) <= steps) ?? [240, 'yyyy'];
  const start = new Date(from);
  let month = start.getUTCFullYear() * 12 + start.getUTCMonth();
  month = Math.ceil(month / months) * months;
  for (; ; month += months) {
    const at = Date.UTC(Math.floor(month / 12), month % 12, 1);
    if (at > to || ticks.length > 60) {
      break;
    }
    if (at >= from) {
      ticks.push(at);
    }
  }
  return { from, to, ticks, format };
}
