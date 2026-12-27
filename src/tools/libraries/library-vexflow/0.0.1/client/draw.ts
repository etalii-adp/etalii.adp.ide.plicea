/* Drawing one system with VexFlow at the places an engraver gives (etalii.adp spec 120, FR-022, research R2): each bar
   of each staff is a stave of VexFlow from its bar line to the next, each note is placed at its x itself rather than by
   VexFlow's formatter, and each sign is drawn in a group of its own that carries its id and the place of its text
   (data-sign, data-from), so that a click on it finds the note and the text again. */
import type * as VexFlowModule from 'vexflow';
import type { BarLine, ChangeSign, Clef, NoteSign, SignBox, SignPitch, StaffSign, SystemSign } from '../public';
import { present } from '../../../../../core/platform/present';

export type VF = typeof VexFlowModule;
export type Note = VexFlowModule.StaveNote;
export type Stave = VexFlowModule.Stave;

/* VexFlow draws a staff space as 10 units */
export const UNIT = 10;
/* the room drawn above the first staff and below the last, in staff spaces */
export const ROOM = 8;

const STEPS = 'cdefgab';
const DURATIONS: Record<number, string> = {
  [-1]: '1/2',
  0: 'w',
  1: 'h',
  2: 'q',
  3: '8',
  4: '16',
  5: '32',
  6: '64',
  7: '128',
};
const KEYS = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
const ACCIDENTALS: Record<string, string> = {
  '0.5': '#',
  '-0.5': 'b',
  '0': 'n',
  '1': '##',
  '-1': 'bb',
  '0.25': '+',
  '-0.25': 'd',
  '0.75': '++',
  '-0.75': 'db',
};
/* the letters of a dynamic as Bravura draws them */
const DYNAMIC_LETTERS: Record<string, string> = {
  p: 'dynamicPiano',
  m: 'dynamicMezzo',
  f: 'dynamicForte',
  r: 'dynamicRinforzando',
  s: 'dynamicSforzando',
  z: 'dynamicZ',
  n: 'dynamicNiente',
};

const keyOf = (pitch: SignPitch): string =>
  `${STEPS[pitch.step]}/${pitch.octave + 4}${pitch.head === 'cross' ? '/x2' : ''}`;
const keySpec = (fifths: number): string =>
  present(KEYS[Math.max(-7, Math.min(7, fifths)) + 7], 'KEYS[Math.max(-7, Math.min(7, fifths)) + 7]');
/* VexFlow's name of a clef, and the octave sign it carries */
const clefOf = (clef: Clef): [string, string | undefined] => {
  if (clef === 'treble_8') {
    return ['treble', '8vb'];
  }
  if (clef === 'treble^8') {
    return ['treble', '8va'];
  }
  if (clef === 'bass_8') {
    return ['bass', '8vb'];
  }
  if (clef === 'baritone-c') {
    return ['baritone-c', undefined];
  }
  return [clef, undefined];
};

/* the clef notes are placed by, and VexFlow's octave shift for it (taken off the octave a note is drawn in): a clef
   with 8 below (a guitar's, a tenor's) shows its notes an octave above their pitch */
interface Drawn {
  readonly clef: string;
  readonly shift: number;
}
const drawnIn = (clef: Clef): Drawn => {
  const [name, octave] = clefOf(clef);
  return { clef: name, shift: octave === '8vb' ? -1 : octave === '8va' ? 1 : 0 };
};

const barType = (vf: VF, line: BarLine): number =>
  ({
    single: vf.BarlineType.SINGLE,
    double: vf.BarlineType.DOUBLE,
    end: vf.BarlineType.END,
    repeatBegin: vf.BarlineType.REPEAT_BEGIN,
    repeatEnd: vf.BarlineType.REPEAT_END,
    repeatBoth: vf.BarlineType.REPEAT_BOTH,
    dashed: vf.BarlineType.DASHED,
    none: vf.BarlineType.NONE,
  })[line];

export interface DrawnSystem {
  readonly element: SVGElement;
  /* the height drawn, and how far above the system's y = 0 it starts, in staff spaces */
  readonly height: number;
  readonly top: number;
  /* where each note and staff was drawn, by its id */
  readonly boxes: ReadonlyMap<string, SignBox>;
}

export interface Bar {
  readonly stave: Stave;
  readonly from: number;
  readonly to: number;
}

/* the staves of one staff, bar by bar, with the clef that holds at each x */
export function stavesOf(
  vf: VF,
  staff: StaffSign,
  system: SystemSign,
  top: number,
): { bars: Bar[]; clefAt: (x: number) => Drawn; within: Within[] } {
  const lines = staff.lines ?? 5;
  const ends = [system.left, ...staff.bars.map(bar => bar.x)];
  if (present(ends.at(-1), 'ends.at(-1)') < system.width - 0.01) {
    ends.push(system.width);
  }
  const changes = [...(staff.changes ?? [])].sort((a, b) => a.x - b.x);
  const clefs: Array<{ x: number; clef: Drawn }> = [{ x: -Infinity, clef: drawnIn(staff.clef ?? 'treble') }];
  for (const change of changes) {
    if (change.clef) {
      clefs.push({ x: change.x, clef: drawnIn(change.clef) });
    }
  }
  const bars: Bar[] = [];
  for (let index = 0; index + 1 < ends.length; index++) {
    const from = present(ends[index], 'ends[index]');
    const to = present(ends[index + 1], 'ends[index + 1]');
    const stave = new vf.Stave(from * UNIT, (top + staff.y - 4) * UNIT, (to - from) * UNIT, { numLines: lines });
    stave.setBegBarType(index === 0 ? vf.BarlineType.SINGLE : vf.BarlineType.NONE);
    const line =
      staff.bars.find(bar => Math.abs(bar.x - to) < 0.01)?.line ?? (index + 2 === ends.length ? 'none' : 'single');
    stave.setEndBarType(barType(vf, line));
    if (index === 0) {
      if (staff.clef) {
        const [clef, octave] = clefOf(staff.clef);
        stave.addClef(clef, 'default', octave);
      }
      if (staff.key) {
        stave.addKeySignature(keySpec(staff.key));
      }
      if (staff.time) {
        stave.addTimeSignature(staff.time);
      }
    }
    if (staff.bare) {
      stave.setConfigForLines(Array.from({ length: lines }, () => ({ visible: false })));
    }
    bars.push({ stave, from, to });
  }
  /* a change at a bar line: its clef before the line, its key and time after it, as LilyPond prints them */
  const within: Within[] = [];
  for (const change of changes) {
    placeChange(bars, change, within);
  }
  const clefAt = (x: number): Drawn =>
    present(clefs.filter(clef => clef.x <= x + 0.01).at(-1), 'clefs.filter(clef => clef.x <= x + 0.01).at(-1)').clef;
  return { bars, clefAt, within };
}

/* a clef that changes inside a bar, drawn small where it stands */
interface Within {
  readonly stave: Stave;
  readonly x: number;
  readonly clef: string;
  readonly octave?: string;
}

function placeChange(bars: Bar[], change: ChangeSign, within: Within[]): void {
  const at = bars.findIndex(bar => change.x >= bar.from - 0.01 && change.x < bar.to - 0.01);
  if (at < 0) {
    return;
  }
  const bar = present(bars[at], 'bars[at]');
  const atStart = Math.abs(change.x - bar.from) < 1.5;
  if (change.clef) {
    const [clef, octave] = clefOf(change.clef);
    if (atStart && at > 0) {
      present(bars[at - 1], 'bars[at - 1]').stave.addEndClef(clef, 'small', octave);
    } else if (bar.to - change.x < 3) {
      bar.stave.addEndClef(clef, 'small', octave);
    } else if (!atStart) {
      within.push({ stave: bar.stave, x: change.x, clef, octave });
    } else {
      bar.stave.addClef(clef, 'small', octave);
    }
  }
  if (change.key !== undefined) {
    bar.stave.addKeySignature(keySpec(change.key));
  }
  if (change.time) {
    bar.stave.addTimeSignature(change.time);
  }
}

/* A note as VexFlow draws it. */
export function noteOf(vf: VF, sign: NoteSign, drawn: Drawn): Note {
  const clef = drawn.clef;
  const duration = DURATIONS[sign.log] ?? 'q';
  if (sign.rest) {
    return new vf.StaveNote({ keys: ['b/4'], duration: duration + 'r', dots: sign.dots });
  }
  const struct = {
    keys: sign.pitches.map(keyOf),
    duration,
    dots: sign.dots,
    clef,
    octaveShift: drawn.shift,
    autoStem: !sign.stem,
    stemDirection: sign.stem === 'down' ? -1 : 1,
  };
  const note = sign.grace ? new vf.GraceNote({ ...struct, slash: false }) : new vf.StaveNote(struct);
  sign.pitches.forEach((pitch, index) => {
    if (pitch.accidental === undefined) {
      return;
    }
    const accidental = new vf.Accidental(ACCIDENTALS[String(pitch.accidental)] ?? 'n');
    if (pitch.cautionary) {
      accidental.setAsCautionary();
    }
    note.addModifier(accidental, index);
  });
  return note;
}

/* the articulations, dynamics, words, syllables and tremolo of a note */
export function decorate(vf: VF, note: Note, sign: NoteSign): void {
  for (const articulation of sign.articulations ?? []) {
    const char = (vf.VexFlow.Glyphs as unknown as Record<string, string>)[articulation.glyph];
    if (!char) {
      continue;
    }
    note.addModifier(
      new vf.Articulation(char).setPosition(
        articulation.above ? vf.Modifier.Position.ABOVE : vf.Modifier.Position.BELOW,
      ),
      0,
    );
  }
  for (const text of sign.texts ?? []) {
    const annotation = new vf.Annotation(text.text);
    annotation.setFont('Academico', 11, 'normal', text.italic ? 'italic' : 'normal');
    annotation.setVerticalJustification(
      text.above ? vf.AnnotationVerticalJustify.TOP : vf.AnnotationVerticalJustify.BOTTOM,
    );
    note.addModifier(annotation, 0);
  }
  if (sign.dynamic) {
    const chars = Array.from(sign.dynamic)
      .map(letter => (vf.VexFlow.Glyphs as unknown as Record<string, string>)[DYNAMIC_LETTERS[letter] ?? ''] ?? '')
      .join('');
    if (chars) {
      const annotation = new vf.Annotation(chars);
      annotation.setFont('Bravura', 30);
      annotation.setVerticalJustification(vf.AnnotationVerticalJustify.BOTTOM);
      note.addModifier(annotation, 0);
    }
  }
  for (const syllable of sign.lyrics ?? []) {
    const annotation = new vf.Annotation(syllable.text + (syllable.hyphen ? ' -' : ''));
    annotation.setFont('Academico', 11);
    annotation.setVerticalJustification(vf.AnnotationVerticalJustify.BOTTOM);
    note.addModifier(annotation, 0);
  }
  if (sign.tremolo) {
    note.addModifier(new vf.Tremolo(sign.tremolo), 0);
  }
}

export const boxOf = (
  box: { getX: () => number; getY: () => number; getW: () => number; getH: () => number },
  top: number,
): SignBox => ({
  x: box.getX() / UNIT,
  y: box.getY() / UNIT - top,
  width: box.getW() / UNIT,
  height: box.getH() / UNIT,
});
