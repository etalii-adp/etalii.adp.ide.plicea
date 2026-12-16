/* The Music Engraving Designer (etalii.adp spec 120): the score is the text of its file, read with the files it
   includes, and shown as the pages of sheet music its engraver lays out (view.tsx). Which book shows, how its pages
   show, the zoom and the page in sight are kept as the page keeps the look of a document. A new score starts as the
   starter says (disk/starter.ts). */
import { h, type VNode } from 'preact';
import { toolBy, type Shown, type Tool } from '../../../../core/client/common/tool/kit';
import { starter } from '../disk/starter';
import { signSheet } from './properties';
import { MusicPages, NO_LOOK, type Look } from './view.tsx';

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
    /* what the Properties say of the note, chord or rest that is marked */
    sheet: (doc, element, sheets) => signSheet(doc, element, sheets),
  }),
);
