/* The plan of a system: which staves it has, and how wide each column of it is. */
import type { MusicEvent, ScoreMusic } from '../../format/types';
import type { Bravura } from '../../../../../libraries/library-vexflow/0.0.1/client/public';
import {
  type BarPlan,
  type Column,
  DRAWN,
  type Opening,
  type Plan,
  type StaffPlan,
  type Start,
  columnAt,
  commonShortest,
  restsOnly,
  spaceFor,
  stavesOf,
} from './columns';
import { type Rational, ZERO, add, compare, rational, same, sub, value } from '../../format/rational';
import { present } from '../../../../../../core/platform/present';
import { clefNamed, fifthsOf, timeShown } from './notation';

/* lays a score out in time */
export function planOf(score: ScoreMusic, bravura: Bravura): Plan {
  const { staves, groups } = stavesOf(score.music);
  const plans: StaffPlan[] = staves.map((staff, index) => ({
    staff,
    index,
    voices: staff.voices.filter(voice => !voice.hidden),
    lyrics: staff.lyrics,
  }));
  const bars: BarPlan[] = score.bars.map((bar, index) => ({
    index,
    number: bar.number,
    numbers: 1,
    at: bar.at,
    end: score.bars[index + 1]?.at ?? score.length,
    time: bar.time,
    columns: [],
    starts: new Map(),
    line: index + 1 === score.bars.length ? 'end' : 'single',
    repeatStart: false,
    above: [],
  }));
  if (!bars.length) {
    return {
      staves: plans,
      groups,
      bars,
      opening: plans.map((plan): Opening => ({ clef: plan.staff.kind === 'DrumStaff' ? 'percussion' : 'treble' })),
    };
  }
  /* the last bar that starts at or before a moment, found by halving: a score has thousands of events and hundreds of
     bars */
  const barAt = (at: Rational): BarPlan => {
    let low = 0;
    let high = bars.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (compare(present(bars[middle], 'bars[middle]').at, at) <= 0) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }
    return present(bars[low], 'bars[low]');
  };
  /* a bar that ends where a moment is: the bar before the one that starts there */
  const barEnding = (at: Rational): BarPlan | undefined => {
    const index = bars.findIndex(bar => same(bar.at, at));
    return index > 0 ? bars[index - 1] : index < 0 && same(at, score.length) ? bars.at(-1) : undefined;
  };
  const opening: Opening[] = plans.map((plan): Opening => ({
    clef: plan.staff.kind === 'DrumStaff' ? 'percussion' : 'treble',
  }));
  const columns = new Map<string, Column>();
  const compressedAt: Array<{ at: Rational; on: boolean }> = [];
  for (const plan of plans) {
    plan.voices.forEach((voice, voiceIndex) => {
      let graceRun: MusicEvent[] = [];
      for (const event of voice.events) {
        const bar = barAt(event.at);
        const atStart = same(bar.at, event.at);
        switch (event.kind) {
          case 'clef':
          case 'key':
          case 'time': {
            const change: Start =
              event.kind === 'clef'
                ? { clef: clefNamed(event.value) }
                : event.kind === 'key'
                  ? { key: fifthsOf(event) }
                  : { time: timeShown(event.value ?? '4/4') };
            if (same(event.at, ZERO)) {
              Object.assign(present(opening[plan.index], 'opening[plan.index]'), change);
            } else if (atStart) {
              /* a time is every staff's */
              const staves = event.kind === 'time' ? plans.map(one => one.index) : [plan.index];
              for (const staff of staves) {
                bar.starts.set(staff, { ...bar.starts.get(staff), ...change });
              }
            } else if (event.kind === 'clef') {
              columnAt(columns, event.at, 0).entries.push({ staff: plan.index, voice: voiceIndex, event });
            }
            break;
          }
          case 'bar': {
            const ending = barEnding(event.at);
            const line = event.value ?? '|';
            const kind =
              line === '|.'
                ? 'end'
                : line === '||'
                  ? 'double'
                  : line.startsWith(':') && line.endsWith(':')
                    ? 'repeatBoth'
                    : line.startsWith(':')
                      ? 'repeatEnd'
                      : line.endsWith(':')
                        ? 'repeatBegin'
                        : line === ''
                          ? 'none'
                          : line === '!'
                            ? 'dashed'
                            : 'single';
            if (kind === 'repeatBegin' && atStart) {
              bar.repeatStart = true;
            } else if (ending) {
              ending.line = kind;
            }
            break;
          }
          case 'repeat': {
            if (event.value === 'start') {
              /* a repeat from the very start has no sign */
              if (atStart && compare(event.at, ZERO) > 0) {
                bar.repeatStart = true;
              }
            } else {
              const ending = barEnding(event.at);
              if (ending) {
                ending.line = ending.line === 'repeatBegin' ? 'repeatBoth' : 'repeatEnd';
              }
            }
            break;
          }
          case 'volta':
          case 'tempo':
          case 'mark':
            if (event.value && !event.value.startsWith('ottava:')) {
              bar.above.push({ at: event.at, text: event.value.replace(/^\w+:/, '') });
            }
            break;
          case 'break': {
            const ending = barEnding(event.at) ?? bar;
            ending.breakAfter = event.value === 'pageBreak' ? 'pageBreak' : 'break';
            break;
          }
          case 'timing':
            if (event.value === 'compress' || event.value === 'expand') {
              compressedAt.push({ at: event.at, on: event.value === 'compress' });
            }
            break;
          default:
            if (!DRAWN.has(event.kind)) {
              break;
            }
            if (event.grace) {
              graceRun.push(event);
              break;
            }
            graceRun.forEach((grace, index) => {
              columnAt(columns, event.at, index - graceRun.length).entries.push({
                staff: plan.index,
                voice: voiceIndex,
                event: grace,
              });
            });
            graceRun = [];
            columnAt(columns, event.at, 0).entries.push({ staff: plan.index, voice: voiceIndex, event });
            /* a rest of several bars is a rest in each of them, unless they are drawn as one */
            if (event.kind === 'fullBarRest') {
              const end = add(event.at, event.length);
              for (const later of bars) {
                if (compare(later.at, event.at) > 0 && compare(later.at, end) < 0) {
                  columnAt(columns, later.at, 0).entries.push({ staff: plan.index, voice: voiceIndex, event });
                }
              }
            }
        }
      }
    });
  }
  /* each bar takes its columns, in time and grace order */
  const ordered = [...columns.values()].sort((a, b) => compare(a.at, b.at) || a.grace - b.grace);
  for (const column of ordered) {
    barAt(column.at).columns.push(column);
  }
  const shortest = commonShortest(bars);
  for (const bar of bars) {
    widthsOf(bar, shortest, flaggedOf(bar), bravura);
  }
  /* bars of rest on every staff, while rests are compressed, are drawn as one */
  compressedAt.sort((a, b) => compare(a.at, b.at));
  const merged: BarPlan[] = [];
  for (const bar of bars) {
    const compress = compressedAt.filter(one => compare(one.at, bar.at) <= 0).at(-1)?.on ?? false;
    const last = merged.at(-1);
    if (
      compress &&
      last &&
      restsOnly(last) &&
      restsOnly(bar) &&
      !bar.starts.size &&
      !bar.above.length &&
      last.line === 'single' &&
      !last.breakAfter
    ) {
      merged[merged.length - 1] = {
        ...last,
        end: bar.end,
        numbers: last.numbers + 1,
        line: bar.line,
        breakAfter: bar.breakAfter,
      };
    } else {
      merged.push(bar);
    }
  }
  /* bars of rest drawn as one show their number over the rest, which takes room */
  for (const bar of merged) {
    if (bar.numbers > 1) {
      for (const column of bar.columns) {
        column.ink = Math.max(column.ink, 8);
        column.ideal = Math.max(column.ideal, 8.3);
      }
    }
  }
  return { staves: plans, groups, bars: merged, opening };
}

/* The eighths and shorter of a bar that are drawn with a flag: those with no such note beside them in their voice to
   be beamed with. Beamed notes have no flag, so they need no room for one. */
function flaggedOf(bar: BarPlan): Set<MusicEvent> {
  const voices = new Map<string, MusicEvent[]>();
  for (const column of bar.columns) {
    for (const { staff, voice, event } of column.entries) {
      const key = `${staff}/${voice}`;
      if (!voices.has(key)) {
        voices.set(key, []);
      }
      present(voices.get(key), 'voices.get(key)').push(event);
    }
  }
  const short = (event: MusicEvent | undefined): boolean =>
    !!event && (event.kind === 'note' || event.kind === 'chord') && !event.grace && (event.duration?.log ?? 2) >= 3;
  const flagged = new Set<MusicEvent>();
  for (const events of voices.values()) {
    events.forEach((event, index) => {
      if (short(event) && !short(events[index - 1]) && !short(events[index + 1])) {
        flagged.add(event);
      }
    });
  }
  return flagged;
}

const HEADS: Record<number, string> = { [-1]: 'noteheadDoubleWhole', 0: 'noteheadWhole', 1: 'noteheadHalf' };

/* the space each column of a bar asks, and the ink it holds */
function widthsOf(bar: BarPlan, shortest: number, flagged: ReadonlySet<MusicEvent>, bravura: Bravura): void {
  const main = bar.columns.filter(column => column.grace === 0);
  for (const column of bar.columns) {
    let ink = 0;
    let before = 0;
    let dots = 0;
    let flag = 0;
    for (const { event } of column.entries) {
      if (event.kind === 'spacer') {
        continue;
      }
      if (event.kind === 'fullBarRest') {
        ink = Math.max(ink, 2);
        continue;
      }
      const log = event.duration?.log ?? 2;
      const head = event.kind === 'rest' ? 1.2 : bravura.width(HEADS[log] ?? 'noteheadBlack');
      /* a second in a chord puts a head on the other side of the stem */
      const steps = (event.notes ?? []).map(note => note.pitch.octave * 7 + note.pitch.step).sort((a, b) => a - b);
      const seconds = steps.some(
        (step, index) => index > 0 && step - present(steps[index - 1], 'steps[index - 1]') === 1,
      );
      ink = Math.max(ink, head * (seconds ? 2 : 1) * (event.grace ? 0.7 : 1));
      const accidentals = (event.notes ?? []).filter(note => note.pitch.alter !== 0 || note.accidental).length;
      before = Math.max(before, Math.min(accidentals, 3) * 1.1);
      dots = Math.max(dots, (event.duration?.dots ?? 0) * 0.6);
      flag = Math.max(flag, flagged.has(event) ? 0.9 : 0);
    }
    column.ink = ink + dots + flag;
    const asked = column.ink;
    column.before = before;
    if (column.grace < 0) {
      column.ideal = column.ink + 0.6;
      continue;
    }
    const index = main.indexOf(column);
    const next = main[index + 1]?.at ?? bar.end;
    const distance = value(sub(next, column.at));
    column.ideal = Math.max(spaceFor(distance, shortest), asked + 0.3);
  }
}

/* the rational length of the music in bars, for the tests */
export const barsLength = (plan: Plan): Rational =>
  plan.bars.reduce((sum, bar) => add(sum, sub(bar.end, bar.at)), rational(0));
