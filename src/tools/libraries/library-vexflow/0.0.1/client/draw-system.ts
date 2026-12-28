/* Draws one system of a score: its staves, its notes and what spans them. */
import type * as VexFlowModule from 'vexflow';
import {
  type Bar,
  type DrawnSystem,
  type Note,
  ROOM,
  type Stave,
  UNIT,
  type VF,
  boxOf,
  decorate,
  noteOf,
  stavesOf,
} from './draw';
import type { NoteSign, SignBox, SpanSign, SystemSign } from '../public';
import { perhaps, present } from '../../../../../core/platform/present';
import { ignored } from '../../../../../core/log';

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
        } catch (error) {
          /* a sign VexFlow cannot draw is left out, and the rest of the system drawn */ ignored(
            'library-vexflow/draw-system',
          )(error);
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
    } catch (error) {
      /* a span VexFlow cannot draw, as a tie between notes it cannot join, is left out rather than the system */ ignored(
        'library-vexflow/draw-system',
      )(error);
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
