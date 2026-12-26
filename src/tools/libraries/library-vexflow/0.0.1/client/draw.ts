/* Drawing one system with VexFlow at the places an engraver gives (etalii.adp spec 120, FR-022, research R2): each bar
   of each staff is a stave of VexFlow from its bar line to the next, each note is placed at its x itself rather than by
   VexFlow's formatter, and each sign is drawn in a group of its own that carries its id and the place of its text
   (data-sign, data-from), so that a click on it finds the note and the text again. */
import type * as VexFlowModule from 'vexflow';
import type {
  BarLine,
  ChangeSign,
  Clef,
  NoteSign,
  SignBox,
  SignPitch,
  SpanSign,
  StaffSign,
  SystemSign,
} from '../public';
import { perhaps, present } from '../../../../../core/platform/present';

type VF = typeof VexFlowModule;
type Note = VexFlowModule.StaveNote;
type Stave = VexFlowModule.Stave;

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

interface Bar {
  readonly stave: Stave;
  readonly from: number;
  readonly to: number;
}

/* the staves of one staff, bar by bar, with the clef that holds at each x */
function stavesOf(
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

function noteOf(vf: VF, sign: NoteSign, drawn: Drawn): Note {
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
function decorate(vf: VF, note: Note, sign: NoteSign): void {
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

const boxOf = (
  box: { getX: () => number; getY: () => number; getW: () => number; getH: () => number },
  top: number,
): SignBox => ({
  x: box.getX() / UNIT,
  y: box.getY() / UNIT - top,
  width: box.getW() / UNIT,
  height: box.getH() / UNIT,
});

/* draws a system into an element of the page (a div or an svg element), which VexFlow draws a new svg element into */
export function drawSystem(vf: VF, target: HTMLDivElement, system: SystemSign): DrawnSystem {
  const last = system.staves.at(-1);
  const bottom = last ? last.y + (last.lines ?? 5) - 1 : 0;
  const height = bottom + 2 * ROOM;
  const top = ROOM;
  const renderer = new vf.Renderer(target, vf.Renderer.Backends.SVG);
  renderer.resize(system.width * UNIT, height * UNIT);
  const context = renderer.getContext() as VexFlowModule.SVGContext;
  const boxes = new Map<string, SignBox>();
  const firstStaves: Stave[] = [];
  const notes = new Map<string, Note>();
  const drawLater: Array<() => void> = [];

  for (const staff of system.staves) {
    const { bars, clefAt, within } = stavesOf(vf, staff, system, top);
    firstStaves.push(present(bars[0], 'bars[0]').stave);
    const group = context.openGroup('staff', staff.id);
    group.setAttribute('data-sign', staff.id);
    if (staff.from) {
      group.setAttribute('data-from', staff.from);
    }
    for (const bar of bars) {
      bar.stave.setContext(context).draw();
    }
    for (const one of within) {
      const clef = new vf.ClefNote(one.clef, 'small', one.octave);
      clef.setStave(one.stave);
      const tick = new vf.TickContext();
      tick.addTickable(clef);
      tick.preFormat();
      tick.setX(one.x * UNIT - one.stave.getNoteStartX());
      clef.setContext(context).draw();
    }
    context.closeGroup();
    const barOf = (x: number): Bar =>
      bars.find(bar => x >= bar.from - 0.01 && x < bar.to - 0.01) ?? present(bars.at(-1), 'bars.at(-1)');

    /* the notes at one x of a staff share a tick context, so that their heads and accidentals keep out of each other's way */
    const atX = new Map<number, { context: VexFlowModule.TickContext; bar: Bar }>();
    const placed: Array<{ note: Note; sign: NoteSign }> = [];
    staff.voices.forEach((voice, voiceIndex) => {
      for (const sign of voice) {
        const bar = barOf(sign.x);
        if (sign.word !== undefined) {
          const word = sign.word;
          drawLater.push(() => {
            const group = context.openGroup('word', sign.id);
            group.setAttribute('data-sign', sign.id);
            if (sign.from) {
              group.setAttribute('data-from', sign.from);
            }
            const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            text.setAttribute('class', 'vf-word');
            text.setAttribute('x', String(sign.x * UNIT));
            text.setAttribute('y', String(bar.stave.getYForLine(3)));
            text.setAttribute('font-family', 'Academico, serif');
            text.setAttribute('font-size', '18');
            text.textContent = word;
            group.appendChild(text);
            context.closeGroup();
            boxes.set(sign.id, { x: sign.x, y: staff.y + 1, width: Math.max(2, word.length * 1.1), height: 2.2 });
          });
          continue;
        }
        if (sign.space) {
          const width = sign.space.width;
          drawLater.push(() => {
            const group = context.openGroup('space', sign.id);
            group.setAttribute('data-sign', sign.id);
            if (sign.from) {
              group.setAttribute('data-from', sign.from);
            }
            const top = bar.stave.getYForLine(0);
            const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
            rect.setAttribute('class', 'vf-space');
            rect.setAttribute('x', String(sign.x * UNIT));
            rect.setAttribute('y', String(top));
            rect.setAttribute('width', String(Math.max(1, width * UNIT)));
            rect.setAttribute('height', String(bar.stave.getYForLine((staff.lines ?? 5) - 1) - top));
            group.appendChild(rect);
            context.closeGroup();
            boxes.set(sign.id, { x: sign.x, y: staff.y, width, height: (staff.lines ?? 5) - 1 });
          });
          continue;
        }
        if (sign.barRest) {
          const rest = new vf.MultiMeasureRest(sign.barRest.bars, {
            numberOfMeasures: sign.barRest.bars,
            useSymbols: sign.barRest.bars === 1,
            showNumber: sign.barRest.bars > 1,
          });
          drawLater.push(() => {
            const group = context.openGroup('note', sign.id);
            group.setAttribute('data-sign', sign.id);
            if (sign.from) {
              group.setAttribute('data-from', sign.from);
            }
            rest.setStave(bar.stave).setContext(context).draw();
            context.closeGroup();
            boxes.set(sign.id, {
              x: bar.from,
              y: staff.y,
              width: bar.to - bar.from,
              height: (staff.lines ?? 5) - 1,
            });
          });
          continue;
        }
        const note = noteOf(vf, sign, clefAt(sign.x));
        decorate(vf, note, sign);
        note.setStave(bar.stave);
        const key = Math.round(sign.x * 100) / 100;
        let tick = atX.get(key);
        if (!tick) {
          tick = { context: new vf.TickContext(), bar };
          atX.set(key, tick);
        }
        tick.context.addTickable(note, voiceIndex);
        notes.set(sign.id, note);
        placed.push({ note, sign });
      }
    });
    vf.Dot.buildAndAttach(
      placed.filter(({ sign }) => sign.dots > 0).map(({ note }) => note),
      { all: true },
    );
    for (const [x, tick] of atX) {
      tick.context.preFormat();
      tick.context.setX(x * UNIT - tick.bar.stave.getNoteStartX());
    }
    drawLater.push(() => {
      for (const { note, sign } of placed) {
        const group = context.openGroup('note', sign.id);
        group.setAttribute('data-sign', sign.id);
        if (sign.from) {
          group.setAttribute('data-from', sign.from);
        }
        try {
          note.setContext(context).draw();
        } catch {
          /* a sign VexFlow cannot draw is left out, and the rest of the system drawn */
        }
        context.closeGroup();
        const box = perhaps(note.getBoundingBox());
        if (box) {
          boxes.set(sign.id, boxOf(box, top));
        }
      }
    });
    drawLater.push(() => {
      drawSpans(vf, context, staff.spans ?? [], notes);
    });
    boxes.set(staff.id, {
      x: system.left,
      y: staff.y,
      width: system.width - system.left,
      height: (staff.lines ?? 5) - 1,
    });
  }

  /* beams first, as they set the stems the notes are drawn with */
  const beams: Array<{ beam: VexFlowModule.Beam; ids: string[] }> = [];
  for (const staff of system.staves) {
    for (const span of staff.spans ?? []) {
      if (span.kind === 'beam') {
        const ids = span.notes.filter(id => notes.has(id));
        if (ids.length > 1) {
          beams.push({ beam: new vf.Beam(ids.map(id => present(notes.get(id), 'notes.get(id)'))), ids });
        }
      }
    }
  }
  for (const draw of drawLater) {
    draw();
  }
  for (const { beam, ids } of beams) {
    beam.setContext(context).draw();
    ownStems(context.svg, ids, notes);
  }

  for (const group of system.groups ?? []) {
    const from = firstStaves[group.from];
    const to = firstStaves[group.to];
    if (!from || !to) {
      continue;
    }
    const connector = new vf.StaveConnector(from, to).setType(group.kind === 'line' ? 'singleLeft' : group.kind);
    if (group.name) {
      connector.setText(group.name);
    }
    connector.setContext(context).draw();
  }
  if (system.staves.length > 1 && firstStaves.length > 1) {
    new vf.StaveConnector(present(firstStaves[0], 'firstStaves[0]'), present(firstStaves.at(-1), 'firstStaves.at(-1)'))
      .setType('singleLeft')
      .setContext(context)
      .draw();
  }
  for (const [index, staff] of system.staves.entries()) {
    if (staff.name && firstStaves[index]) {
      const text = new vf.StaveText(staff.name, vf.Modifier.Position.LEFT);
      present(firstStaves[index], 'firstStaves[index]').addModifier(text);
      text.setStave(present(firstStaves[index], 'firstStaves[index]')).setContext(context).draw();
    }
  }
  return { element: context.svg, height, top, boxes };
}

/* A beam draws the stems of its notes in its own group: each is moved into its note's group, so that a note marked or
   found by a click is the whole note, its stem too. The beam's group says which notes it joins (data-signs). */
function ownStems(svg: SVGElement, ids: readonly string[], notes: ReadonlyMap<string, Note>): void {
  const beam = svg.lastElementChild;
  if (!beam?.classList.contains('vf-beam')) {
    return;
  }
  beam.setAttribute('data-signs', ids.join(' '));
  const stems = [...beam.children].filter(child => child.classList.contains('vf-stem'));
  const stemmed = ids.filter(id => present(notes.get(id), 'notes.get(id)').getStem());
  if (stems.length !== stemmed.length) {
    return;
  }
  stemmed.forEach((id, index) =>
    svg.querySelector(`[data-sign="${id}"]`)?.appendChild(present(stems[index], 'stems[index]')),
  );
}

function drawSpans(
  vf: VF,
  context: VexFlowModule.SVGContext,
  spans: readonly SpanSign[],
  notes: ReadonlyMap<string, Note>,
): void {
  for (const span of spans) {
    try {
      drawSpan(vf, context, span, notes);
    } catch {
      /* a span VexFlow cannot draw, as a tie between notes it cannot join, is left out rather than the system */
    }
  }
}

function drawSpan(vf: VF, context: VexFlowModule.SVGContext, span: SpanSign, notes: ReadonlyMap<string, Note>): void {
  {
    switch (span.kind) {
      case 'tie': {
        const first = notes.get(span.from);
        const last = span.to ? notes.get(span.to) : undefined;
        if (!first && !last) {
          break;
        }
        /* a tie joins the heads of the same pitch at its two ends */
        const keys = (note: Note) => note.getKeys().map(key => key.toLowerCase());
        const firstKeys = first ? keys(first) : [];
        const lastKeys = last ? keys(last) : [];
        const firstIndexes: number[] = [];
        const lastIndexes: number[] = [];
        if (first && last) {
          firstKeys.forEach((key, index) => {
            const other = lastKeys.indexOf(key);
            if (other >= 0) {
              firstIndexes.push(index);
              lastIndexes.push(other);
            }
          });
        } else {
          (first ? firstKeys : lastKeys).forEach((_, index) => {
            firstIndexes.push(index);
            lastIndexes.push(index);
          });
        }
        if (!firstIndexes.length) {
          break;
        }
        new vf.StaveTie({ firstNote: first ?? null, lastNote: last ?? null, firstIndexes, lastIndexes })
          .setContext(context)
          .draw();
        break;
      }
      case 'slur':
      case 'phrasingSlur': {
        const first = notes.get(span.from);
        const last = span.to ? notes.get(span.to) : undefined;
        if (!first && !last) {
          break;
        }
        new vf.Curve(first, last, { invert: span.above === false, thickness: span.kind === 'phrasingSlur' ? 1.5 : 2 })
          .setContext(context)
          .draw();
        break;
      }
      case 'tuplet': {
        const held = span.notes.map(id => notes.get(id)).filter((note): note is Note => !!note);
        if (!held.length) {
          break;
        }
        new vf.Tuplet(held, { numNotes: span.actual, notesOccupied: span.normal, bracketed: span.bracket ?? true })
          .setContext(context)
          .draw();
        break;
      }
      case 'crescendo':
      case 'decrescendo': {
        const first = notes.get(span.from);
        const last = span.to ? notes.get(span.to) : first;
        if (!first || !last) {
          break;
        }
        new vf.StaveHairpin({ firstNote: first, lastNote: last }, span.kind === 'crescendo' ? 1 : 2)
          .setContext(context)
          .draw();
        break;
      }
      default:
    }
  }
}
