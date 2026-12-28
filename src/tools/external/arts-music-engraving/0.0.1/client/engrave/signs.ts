/* The signs of one system (etalii.adp spec 120, FR-016, FR-020, FR-021): for each staff, its notes and rests at the
   x their columns stand at, with the accidentals the key and the bar ask for, stems up or down by their voice or their
   place, beams by the time signature where none are written, tuplets, ties, slurs, dynamics, hairpins, articulations,
   words and syllables, as LilyPond places them by default. */
import type { BarPlan, Column, Entry, Plan } from './columns';
import type { Lyrics, Mark, MusicEvent, Voice } from '../../format/types';
import { type Rational, ZERO, add, compare, rational, same, sub, value } from '../../format/rational';
import type { NoteSign, SpanSign } from '../../../../../libraries/library-vexflow/0.0.1/client/public';
import { BAR_START } from './breaking';
import { present } from '../../../../../../core/platform/present';
import { signOf } from './notation';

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

export interface Drawn {
  readonly id: string;
  readonly event: MusicEvent;
  readonly bar: BarPlan;
  readonly sign: Writable<Partial<NoteSign>> & { id: string };
  /* the index of its voice in its staff */
  readonly voice: number;
}

export const positionAt = (bar: BarPlan, at: Rational, start: number, allot: readonly number[]): number => {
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
/* What a voice writes in a bar, in order. */
export function entriesOf(column: Column, staff: number): readonly Entry[] {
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
/* The place of an event in its bar. */
export function placeIn(voice: Voice, event: MusicEvent): number {
  let places = placesOf.get(voice);
  if (!places) {
    placesOf.set(voice, (places = new Map(voice.events.map((one, index) => [one, index]))));
  }
  return places.get(event) ?? -1;
}

/* The note before an event, which a tie or a slur comes from. */
export function previousNote(voice: Voice, event: MusicEvent): MusicEvent | undefined {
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

export const HAIRPIN_ENDS: ReadonlySet<string> = new Set(['end']);

/* articulations, dynamics and words of a note */
export function decorate(sign: Drawn['sign'], marks: readonly Mark[]): void {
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

/* written beams, and beams by the time signature where none are written in the bar */
export function beamsOf(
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
export function tupletsOf(events: readonly MusicEvent[], drawnOf: ReadonlyMap<MusicEvent, Drawn>): SpanSign[] {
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
