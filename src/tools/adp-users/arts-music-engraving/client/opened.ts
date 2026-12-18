/* The Music Engraving Designer (etalii.adp spec 120): the score is the text of its file, read with the files it
   includes, and shown as the pages of sheet music its engraver lays out (opened.tsx). Which book shows, how its pages
   show, the zoom and the page in sight are kept as the page keeps the look of a document. A new score starts as the
   starter says (disk/starter.ts). */
import { h, type VNode } from 'preact';
import { pickedOf, toolBy, type Shown, type Tool } from '../../../../core/client/common/tool/kit';
import { starter } from '../disk/starter';
import { signSheet } from './properties';
import { edit } from './operations';
import { scoreOf, signOf } from './shared';
import { toolboxGroups } from './toolbox.tsx';
import { entryEdit } from './toolbox';
import { MusicPages, NO_LOOK, signAt, type Look } from './opened.tsx';

/* where a person was in a score, kept as the page keeps the look of a document */
const LOOK = (id: string): string => `music-engraving-look-${id}`;
const lookOf = (kept: unknown): Look =>
  kept && typeof kept === 'object' ? { ...NO_LOOK, ...(kept as Partial<Look>) } : NO_LOOK;

export const view: Tool = toolBy(host =>
  host.shell.editor<{ text: string }>({
    text: true,
    View: (shown: Shown<{ text: string }>): VNode =>
      h(MusicPages, {
        ...shown,
        look: lookOf(host.shell.looked(LOOK(shown.item.id))),
        keep: (look: Look) => {
          host.shell.look(LOOK(shown.item.id), look);
          host.shell.redraw();
        },
      }) as VNode,
    empty: () => ({ text: starter() }),
    onto: 'the score',
    /* notes, rests and marks, on the note they are dropped on or on what is selected (toolbox.tsx) */
    offers: toolboxGroups(),
    add: (box, adding) => {
      const under = adding.dropped ? signAt(adding.dropped.x, adding.dropped.y) : undefined;
      const read = scoreOf(host, adding.item, box.text);
      const edited = read.waiting
        ? { refused: 'the files the score includes are still being read.' }
        : entryEdit(read.texts, adding, under);
      if (edited.refused !== undefined) {
        host.problems.failed(adding.item, `Adding was not made: ${edited.refused}`);
        return adding.picked;
      }
      /* what changes the score's own text alone is the Toolbox's one change of it; what changes an included file too
         is saved with it as one command */
      if (edited.changed.length === 1 && edited.changed[0] === '') box.text = edited.texts.get('')!;
      else if (edited.changed.length) void edit(host, adding.item, box.text, 'Add', () => edited);
      return edited.picked?.length ? pickedOf(edited.picked.map(signOf)) : adding.picked;
    },
    /* what the Properties say of the note, chord or rest that is marked */
    sheet: (doc, element, sheets) => signSheet(doc, element, sheets),
  }),
);
