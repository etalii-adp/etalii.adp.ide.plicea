/* The signs of one system (etalii.adp spec 120, FR-016, FR-020, FR-021): for each staff, its notes and rests at the
   x their columns stand at, with the accidentals the key and the bar ask for, stems up or down by their voice or their
   place, beams by the time signature where none are written, tuplets, ties, slurs, dynamics, hairpins, articulations,
   words and syllables, as LilyPond places them by default. */
import { chordText } from '../../format/chords';
import { DRUMS } from '../../format/drums';
import type {
  ChangeSign,
  NoteSign,
  SignPitch,
  SpanSign,
  StaffSign,
} from '../../../../../libraries/library-vexflow/0.0.1/client/public';
import { compare, rational, same, sub, add, value, ZERO, type Rational } from '../../model/rational';
import type { Lyrics, Mark, MusicEvent, Voice } from '../../model/types';
import { allotments, BAR_START, changesWidth, type State } from './breaking';
import type { BarPlan, Column, Entry, Plan, StaffPlan } from './columns';
import { clefNamed, keyAlterations, positionOf, signOf } from './notation';
import type { Bravura } from '../../../../../libraries/library-vexflow/0.0.1/client/public';
import { present } from '../../../../../../core/platform/present';

/* where the place of a sign's text is written on its drawing: file and offset */
export const fromText = (event: { from: { file: string; start: number; end: number } }): string =>
  `${event.from.file}:${event.from.start}:${event.from.end}`;

/* the syllables each note of a score sings, by verse, from every staff's lyrics */
export function syllablesOf(plan: Plan): Map<MusicEvent, Array<{ text: string; hyphen: boolean; extender: boolean }>> {
  const sung = new Map<MusicEvent, Array<{ text: string; hyphen: boolean; extender: boolean }>>();
  const voices = plan.staves.flatMap(staff => staff.staff.voices);
  for (const staff of plan.staves) {
    staff.lyrics.forEach((lyrics: Lyrics, verse: number) => {
      const voice = (lyrics.voice ? voices.find(one => one.id === lyrics.voice) : undefined) ?? staff.voices[0];
      if (!voice) {
        return;
      }
      const notes = singing(voice);
      let index = 0;
      let at: Rational = lyrics.at;
      for (const syllable of lyrics.syllables) {
        let note: MusicEvent | undefined;
        if (lyrics.voice) {
          note = notes[index++];
        } else {
          note = notes.find(one => compare(one.at, at) >= 0);
          at = add(at, syllable.length ?? ZERO);
        }
        if (!note) {
          break;
        }
        const verses = sung.get(note) ?? [];
        verses[verse] = { text: syllable.text, hyphen: syllable.hyphen, extender: syllable.extender };
        sung.set(note, verses);
      }
    });
  }
  return sung;
}

/* the notes of a voice a syllable goes to: not those a tie or a slur carries on from the note before */
function singing(voice: Voice): MusicEvent[] {
  const notes: MusicEvent[] = [];
  let tied = false;
  let slurred = 0;
  for (const event of voice.events) {
    if ((event.kind !== 'note' && event.kind !== 'chord') || event.grace) {
      if (event.kind === 'rest') {
        tied = false;
      }
      continue;
    }
    if (!tied && slurred === 0) {
      notes.push(event);
    }
    const starts = event.marks.filter(mark => mark.kind === 'slur' && mark.value === 'start').length;
    const ends = event.marks.filter(mark => mark.kind === 'slur' && mark.value === 'end').length;
    slurred = Math.max(0, slurred + starts - ends);
    tied =
      (event.notes ?? []).some(note => note.tie) ||
      event.marks.some(mark => mark.kind === 'tie' && mark.value === 'start');
  }
  return notes;
}

/* the groups notes are beamed in without written beams: of a time signature, by the length of its notes */
function beamWindow(time: string, log: number): Rational {
  const [count, unit] = time.split('/').map(Number) as [number, number];
  if (!count || !unit) {
    return rational(1, 4);
  }
  if (unit === 8 && count % 3 === 0) {
    return rational(3, 8);
  }
  if ((count === 4 && unit === 4) || (count === 2 && unit === 2)) {
    return log === 3 ? rational(1, 2) : rational(1, 4);
  }
  if (count === 3 && unit === 4) {
    return log === 3 ? rational(3, 4) : rational(1, 4);
  }
  return rational(1, unit);
}

const beamable = (event: MusicEvent): boolean =>
  (event.kind === 'note' || event.kind === 'chord') && !event.grace && (event.duration?.log ?? 2) >= 3;

type Writable<T> = { -readonly [K in keyof T]: T[K] };

interface Drawn {
  readonly id: string;
  readonly event: MusicEvent;
  readonly bar: BarPlan;
  readonly sign: Writable<Partial<NoteSign>> & { id: string };
  /* the index of its voice in its staff */
  readonly voice: number;
}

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
              text: verse?.text ?? '',
              hyphen: verse?.hyphen,
              extender: verse?.extender,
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

const positionAt = (bar: BarPlan, at: Rational, start: number, allot: readonly number[]): number => {
  let x = start + BAR_START;
  for (const [index, column] of bar.columns.entries()) {
    if (compare(column.at, at) >= 0) {
      return x;
    }
    x += present(allot[index], 'allot[index]');
  }
  return x;
};

/* the entries of a column on one staff, parted by staff once per column: a system of many staves would otherwise
   look through every staff's entries for each */
const byStaff = new WeakMap<Column, Map<number, Entry[]>>();
function entriesOf(column: Column, staff: number): readonly Entry[] {
  let parted = byStaff.get(column);
  if (!parted) {
    parted = new Map();
    for (const entry of column.entries) {
      const list = parted.get(entry.staff);
      if (list) {
        list.push(entry);
      } else {
        parted.set(entry.staff, [entry]);
      }
    }
    byStaff.set(column, parted);
  }
  return parted.get(staff) ?? [];
}

/* where each event of a voice is in it, found once per voice: a voice has thousands of events, each looked up */
const placesOf = new WeakMap<Voice, Map<MusicEvent, number>>();
function placeIn(voice: Voice, event: MusicEvent): number {
  let places = placesOf.get(voice);
  if (!places) {
    placesOf.set(voice, (places = new Map(voice.events.map((one, index) => [one, index]))));
  }
  return places.get(event) ?? -1;
}

function previousNote(voice: Voice, event: MusicEvent): MusicEvent | undefined {
  const index = placeIn(voice, event);
  for (let i = index - 1; i >= 0; i--) {
    const one = present(voice.events[i], 'voice.events[i]');
    if (one.kind === 'note' || one.kind === 'chord') {
      return one;
    }
    if (one.kind === 'rest' || one.kind === 'fullBarRest') {
      return undefined;
    }
  }
  return undefined;
}

const HAIRPIN_ENDS = new Set(['end']);

/* articulations, dynamics and words of a note */
function decorate(sign: Drawn['sign'], marks: readonly Mark[]): void {
  const stemUp = sign.stem !== 'down';
  const articulations: Array<{ glyph: string; above: boolean }> = [];
  const texts: Array<{ text: string; above: boolean; italic?: boolean }> = [];
  for (const mark of marks) {
    if (mark.kind === 'articulation' || mark.kind === 'ornament' || mark.kind === 'fermata') {
      const placed = signOf(mark.value, mark.direction, stemUp);
      if (placed) {
        articulations.push(placed);
      }
    } else if (mark.kind === 'dynamic') {
      sign.dynamic = mark.value;
    } else if (mark.kind === 'text' && !['start', 'end', 'group-start', 'group-end'].includes(mark.value)) {
      texts.push({ text: mark.value, above: mark.direction !== 'down', italic: true });
    }
  }
  if (articulations.length) {
    sign.articulations = articulations;
  }
  if (texts.length) {
    sign.texts = texts;
  }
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

/* written beams, and beams by the time signature where none are written in the bar */
function beamsOf(
  events: readonly MusicEvent[],
  drawnOf: ReadonlyMap<MusicEvent, Drawn>,
  bars: readonly BarPlan[],
): SpanSign[] {
  const spans: SpanSign[] = [];
  const written = new Set<string>();
  let open: string[] | undefined;
  for (const event of events) {
    const drawn = present(drawnOf.get(event), 'drawnOf.get(event)');
    if (event.marks.some(mark => mark.kind === 'beam' && mark.value === 'start')) {
      open = [];
    }
    if (open) {
      open.push(drawn.id);
      written.add(drawn.id);
    }
    if (open && event.marks.some(mark => mark.kind === 'beam' && mark.value === 'end')) {
      if (open.length > 1) {
        spans.push({ kind: 'beam', notes: open });
      }
      open = undefined;
    }
  }
  /* notes a written beam holds are beamed by it alone */
  for (const bar of bars) {
    let group: Drawn[] = [];
    let window = -1;
    const close = () => {
      if (group.length > 1) {
        spans.push({ kind: 'beam', notes: group.map(one => one.id) });
      }
      group = [];
    };
    for (const event of events) {
      const drawn = present(drawnOf.get(event), 'drawnOf.get(event)');
      if (drawn.bar !== bar) {
        continue;
      }
      if (!beamable(event) || written.has(drawn.id)) {
        close();
        continue;
      }
      const size = beamWindow(bar.time, 3);
      const at = value(sub(event.at, bar.at)) / value(size);
      const index = Math.floor(at + 1e-9);
      if (index !== window) {
        close();
      }
      window = index;
      group.push(drawn);
    }
    close();
  }
  /* a stem goes the way most of its beam's notes ask */
  for (const span of spans) {
    if (span.kind !== 'beam') {
      continue;
    }
    const signs = span.notes.map(
      id =>
        present(
          [...drawnOf.values()].find(one => one.id === id),
          '[...drawnOf.values()].find(one => one.id === id)',
        ).sign,
    );
    const up = signs.filter(sign => sign.stem === 'up').length;
    const direction = up * 2 >= signs.length ? 'up' : 'down';
    for (const sign of signs) {
      sign.stem = direction;
    }
  }
  return spans;
}

/* notes of one factor, grouped as long as the tuplet's normal notes */
function tupletsOf(events: readonly MusicEvent[], drawnOf: ReadonlyMap<MusicEvent, Drawn>): SpanSign[] {
  const spans: SpanSign[] = [];
  let group: { ids: string[]; factor: Rational; length: Rational; target: Rational } | undefined;
  for (const event of events) {
    const factor = event.duration?.factor;
    const tuplet = factor && !same(factor, rational(1)) && !event.grace && event.kind !== 'fullBarRest';
    if (!tuplet || (group && !same(group.factor, factor))) {
      group = undefined;
      if (!tuplet) {
        continue;
      }
    }
    if (!group) {
      const unit = rational(1, 2 ** Math.max(0, present(event.duration, 'event.duration').log));
      group = {
        ids: [],
        factor: present(factor, 'factor'),
        length: ZERO,
        target: rational(unit.n * present(factor, 'factor').n, unit.d),
      };
    }
    group.ids.push(present(drawnOf.get(event), 'drawnOf.get(event)').id);
    group.length = add(group.length, event.length);
    if (compare(group.length, group.target) >= 0) {
      spans.push({ kind: 'tuplet', notes: group.ids, actual: group.factor.d, normal: group.factor.n });
      group = undefined;
    }
  }
  if (group?.ids.length) {
    spans.push({ kind: 'tuplet', notes: group.ids, actual: group.factor.d, normal: group.factor.n });
  }
  return spans;
}
