/* The signs of a staff that are more than one note: ties, slurs, hairpins and the words above and below. */
import type { BarPlan, Plan, StaffPlan } from './columns';
import { BAR_START, type State, allotments, changesWidth } from './breaking';
import type { MusicEvent } from '../../format/types';
import type {
  Bravura,
  ChangeSign,
  NoteSign,
  SignPitch,
  SpanSign,
  StaffSign,
} from '../../../../../libraries/library-vexflow/0.0.1/client/public';
import {
  type Drawn,
  HAIRPIN_ENDS,
  beamsOf,
  decorate,
  entriesOf,
  fromText,
  placeIn,
  positionAt,
  previousNote,
  tupletsOf,
} from './signs';
import { present } from '../../../../../../core/platform/present';
import { clefNamed, keyAlterations, positionOf } from './notation';
import { chordText } from '../../format/chords';
import { DRUMS } from '../../format/drums';

let counter = 0;
/* ids start again with every engraving, so that one score engraved twice draws the same */
export const startIds = (): void => {
  counter = 0;
};

/* the signs of one staff across the bars of a system, at the x of each column */
export function staffSign(
  plan: Plan,
  staff: StaffPlan,
  bars: readonly BarPlan[],
  barX: readonly number[],
  stretch: number,
  state: State,
  states: readonly State[],
  showTime: boolean,
  sung: ReadonlyMap<MusicEvent, ReadonlyArray<{ text: string; hyphen: boolean; extender: boolean }>>,
  bravura: Bravura,
  y: number,
  name: string | undefined,
): StaffSign {
  const voices: NoteSign[][] = staff.voices.map(() => []);
  const spans: SpanSign[] = [];
  const changes: ChangeSign[] = [];
  const lines: Array<StaffSign['bars'][number]> = [];
  const drawnOf = new Map<MusicEvent, Drawn>();
  let clef = state.clef;
  /* a clef before the first note of a system is the clef the system starts with */
  let opening = state.clef;
  let drawnYet = false;
  const top = plan.staves[0] === staff;

  bars.forEach((bar, index) => {
    const start = present(barX[index], 'barX[index]');
    const allot = allotments(bar, stretch);
    const barState = present(states[index], 'states[index]');
    if (index > 0 && bar.starts.has(staff.index)) {
      const change = present(bar.starts.get(staff.index), 'bar.starts.get(staff.index)');
      changes.push({ x: start, clef: change.clef, key: change.key, time: change.time });
    }
    clef = index === 0 ? opening : barState.clef;
    /* what the key and the bar have altered so far, by step and octave */
    const keyed = keyAlterations(barState.key);
    const memory = new Map<string, number>();
    let x = start + BAR_START + changesWidth(bar, bravura) + (bar.columns[0]?.before ?? 0);
    bar.columns.forEach((column, columnIndex) => {
      for (const entry of entriesOf(column, staff.index)) {
        const event = entry.event;
        if (event.kind === 'clef') {
          clef = clefNamed(event.value);
          if (drawnYet) {
            changes.push({ x: x - 1.5, clef });
          } else {
            opening = clef;
          }
          continue;
        }
        drawnYet = true;
        const id = `s${++counter}`;
        /* empty time is a place a click selects, to the next sign of its voice or the end of its bar */
        if (event.kind === 'spacer') {
          let until = x;
          let later = columnIndex;
          do {
            until += allot[later++] ?? 0;
          } while (
            later < bar.columns.length &&
            !entriesOf(present(bar.columns[later], 'bar.columns[later]'), staff.index).some(
              one => one.voice === entry.voice,
            )
          );
          if (later >= bar.columns.length) {
            until = barX[index + 1] ?? until;
          }
          voices[entry.voice]?.push({
            id,
            from: fromText(event),
            x,
            pitches: [],
            log: 0,
            dots: 0,
            rest: true,
            space: { width: Math.max(2, until - x - 0.5) },
          });
          continue;
        }
        /* the name of a chord is a word where it starts */
        if (event.kind === 'chordName') {
          const [root, bass] = event.notes ?? [];
          if (root) {
            voices[entry.voice]?.push({
              id,
              from: fromText(event),
              x,
              pitches: [],
              log: 0,
              dots: 0,
              rest: true,
              word: chordText(root.pitch, event.value ?? '', bass?.pitch),
            });
          }
          continue;
        }
        const sign: Drawn['sign'] = {
          id,
          from: fromText(event),
          x,
          dots: event.duration?.dots ?? 0,
          log: event.duration?.log ?? 2,
        };
        if (event.kind === 'rest') {
          Object.assign(sign, { rest: true, pitches: [] });
        } else if (event.kind === 'fullBarRest') {
          const width = barX[index + 1] !== undefined ? present(barX[index + 1], 'barX[index + 1]') - start : 8;
          Object.assign(sign, {
            rest: true,
            pitches: [],
            log: 0,
            dots: 0,
            barRest: { bars: bar.numbers, width },
            x: start + 1,
          });
        } else {
          const voice = present(staff.voices[entry.voice], 'staff.voices[entry.voice]');
          const previous = previousNote(voice, event);
          const tiedFrom =
            previous &&
            ((previous.notes ?? []).some(note => note.tie) ||
              previous.marks.some(mark => mark.kind === 'tie' && mark.value === 'start'));
          const pitches: SignPitch[] = (event.notes ?? [])
            .map(note => {
              /* a drum has no accidental, and a cymbal or hi-hat a cross for its head */
              if (note.drum) {
                return {
                  step: note.pitch.step,
                  octave: note.pitch.octave,
                  ...(DRUMS.get(note.drum)?.cross ? { head: 'cross' as const } : {}),
                };
              }
              const key = `${note.pitch.step}:${note.pitch.octave}`;
              const holds = memory.get(key) ?? present(keyed[note.pitch.step], 'keyed[note.pitch.step]');
              const shown = !tiedFrom && (note.pitch.alter !== holds || !!note.accidental);
              memory.set(key, note.pitch.alter);
              return {
                step: note.pitch.step,
                octave: note.pitch.octave,
                accidental: shown ? note.pitch.alter : undefined,
                cautionary: note.accidental === 'cautionary',
              };
            })
            .sort((a, b) => a.octave * 7 + a.step - (b.octave * 7 + b.step));
          sign.pitches = pitches;
          sign.grace = event.grace;
          const role = voice.role;
          if (role) {
            sign.stem = role % 2 === 1 ? 'up' : 'down';
          } else {
            const places = (event.notes ?? []).map(note => positionOf(note.pitch, clef));
            sign.stem = (Math.max(...places) + Math.min(...places)) / 2 < 0 ? 'up' : 'down';
          }
          const tremolo = event.marks.find(mark => mark.kind === 'tremolo');
          if (tremolo) {
            sign.tremolo = Math.max(1, Math.log2(Number(tremolo.value) || 8) - 2);
          }
          const verses = sung.get(event);
          if (verses) {
            sign.lyrics = Array.from(verses, verse => ({
              text: verse.text,
              hyphen: verse.hyphen,
              extender: verse.extender,
            }));
          }
        }
        decorate(sign, event.marks);
        present(voices[entry.voice], 'voices[entry.voice]').push(sign as NoteSign);
        drawnOf.set(event, { id, event, bar, sign, voice: entry.voice });
      }
      x += present(allot[columnIndex], 'allot[columnIndex]');
    });
    if (top) {
      for (const above of bar.above) {
        const at = voices.flat().find(sign => sign.x >= positionAt(bar, above.at, start, allot) - 0.01);
        if (at) {
          (at as { texts?: NoteSign['texts'] }).texts = [...(at.texts ?? []), { text: above.text, above: true }];
        }
      }
    }
    const next = bars[index + 1];
    let line = bar.line;
    if (next?.repeatStart) {
      line = line === 'repeatEnd' ? 'repeatBoth' : 'repeatBegin';
    }
    lines.push({ x: barX[index + 1] ?? present(barX[index], 'barX[index]'), line, number: bar.number });
  });

  /* the events of each voice drawn in this system, in the order the voice has them */
  const drawnIn = staff.voices.map((): MusicEvent[] => []);
  for (const [event, drawn] of drawnOf) {
    present(drawnIn[drawn.voice], 'drawnIn[drawn.voice]').push(event);
  }
  staff.voices.forEach((voice, index) =>
    spans.push(
      ...spansOf(
        present(drawnIn[index], 'drawnIn[index]').sort((a, b) => placeIn(voice, a) - placeIn(voice, b)),
        drawnOf,
        bars,
      ),
    ),
  );
  /* chord names stand on a staff of no lines, clef or bar lines */
  if (staff.staff.kind === 'ChordNames') {
    return {
      id: `staff-${staff.index}`,
      from: fromText(staff.staff),
      y,
      name,
      bars: lines.map(one => ({ ...one, line: 'none' as const })),
      voices,
      bare: true,
    };
  }
  return {
    id: `staff-${staff.index}`,
    from: fromText(staff.staff),
    y,
    clef: opening,
    key: state.key || undefined,
    time: showTime ? state.time : undefined,
    name,
    bars: lines,
    changes,
    voices,
    spans,
  };
}

/* the ties, slurs, hairpins, beams and tuplets of a voice in a system */
/* the ties, slurs, hairpins, beams and tuplets of the events of one voice drawn in a system, in their order */
function spansOf(
  events: readonly MusicEvent[],
  drawnOf: ReadonlyMap<MusicEvent, Drawn>,
  bars: readonly BarPlan[],
): SpanSign[] {
  const spans: SpanSign[] = [];
  const slurs: string[] = [];
  const phrasing: string[] = [];
  let hairpin: { from: string; kind: 'crescendo' | 'decrescendo' } | undefined;
  events.forEach((event, index) => {
    const { id } = present(drawnOf.get(event), 'drawnOf.get(event)');
    const next = events[index + 1];
    const tied =
      (event.notes ?? []).some(note => note.tie) ||
      event.marks.some(mark => mark.kind === 'tie' && mark.value === 'start');
    if (tied) {
      spans.push({ kind: 'tie', from: id, to: next ? present(drawnOf.get(next), 'drawnOf.get(next)').id : undefined });
    }
    for (const mark of event.marks) {
      if (mark.kind === 'slur' || mark.kind === 'phrasingSlur') {
        const open = mark.kind === 'slur' ? slurs : phrasing;
        if (mark.value === 'start') {
          open.push(id);
        } else {
          const from = open.pop();
          if (from) {
            spans.push({
              kind: mark.kind,
              from,
              to: id,
              above: mark.direction === 'up' ? true : mark.direction === 'down' ? false : undefined,
            });
          }
        }
      }
      if (mark.kind === 'hairpin' || mark.kind === 'dynamic') {
        if (
          hairpin &&
          (HAIRPIN_ENDS.has(mark.value) || mark.kind === 'dynamic' || mark.value === '<' || mark.value === '>')
        ) {
          spans.push({ kind: hairpin.kind, from: hairpin.from, to: id });
          hairpin = undefined;
        }
        if (mark.kind === 'hairpin' && (mark.value === '<' || mark.value === '>')) {
          hairpin = { from: id, kind: mark.value === '<' ? 'crescendo' : 'decrescendo' };
        }
      }
    }
  });
  for (const from of [...slurs, ...phrasing]) {
    spans.push({ kind: 'slur', from });
  }
  if (hairpin) {
    spans.push({ kind: hairpin.kind, from: hairpin.from });
  }
  spans.push(...beamsOf(events, drawnOf, bars), ...tupletsOf(events, drawnOf));
  return spans;
}
