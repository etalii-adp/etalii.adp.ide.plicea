/* The Music engraving designer (etalii.adp spec 120): the score is the text of its file, read with the files it
   includes, and shown as the pages of sheet music its engraver lays out (opened.tsx). Which book shows, how its pages
   show, the zoom and the page in sight are kept as the page keeps the look of a document. A new score starts as the
   starter says (disk/starter.ts). */
import {
  type Item,
  type KeyScope,
  type Shown,
  type Tool,
  type ToolHost,
  pickedOf,
  toolBy,
} from '../../../../../core/client/portal/tool/kit';
import { type RefObject, type VNode, h } from 'preact';
import { newExampleFile } from '../disk/starter';
import { toolboxGroups } from './toolbox.tsx';
import { type ScoreRead, scoreOf, signOf } from './shared';
import { entryEdit } from './toolbox';
import { present } from '../../../../../core/platform/present';
import { edit } from './operations';
import { signSheet } from './sign-sheet';
import type { Engraved } from './engrave/engrave';
import type { Engraving } from '../../../../libraries/library-vexflow/0.0.1/client/public';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { Book } from '../format/types';

/* where a person was in a score, kept as the page keeps the look of a document */
const LOOK = (id: string): string => `music-engraving-look-${id}`;

const lookOf = (kept: unknown): Look =>
  kept && typeof kept === 'object' ? { ...NO_LOOK, ...(kept as Partial<Look>) } : NO_LOOK;

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({
  MusicPages,
}: {
  MusicPages: (props: Shown<{ text: string }> & { look: Look; keep: (look: Look) => void }) => VNode;
}): Tool =>
  toolBy(host =>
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
      empty: () => ({ text: newExampleFile() }),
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
        if (edited.changed.length === 1 && edited.changed[0] === '') {
          box.text = present(edited.texts.get(''), "edited.texts.get('')");
        } else if (edited.changed.length) {
          void edit(host, adding.item, box.text, 'Add', () => edited);
        }
        return edited.picked?.length ? pickedOf(edited.picked.map(signOf)) : adding.picked;
      },
      /* what the Properties say of the note, chord or rest that is marked */
      sheet: (doc, element, sheets) => signSheet(doc, element, sheets),
    }),
  );

/* how the pages show: one at a time, two side by side, or all one under the other */
export type PageMode = 'one' | 'side' | 'continuous';

export const MODES: ReadonlyArray<readonly [PageMode, string, string]> = [
  ['one', 'One page', 'doc'],
  ['side', 'Two pages side by side', 'canvas'],
  ['continuous', 'All pages one under the other', 'list'],
];

/* where a person was in a score, kept as the page keeps the look of a document: the book, how the pages show, the
   zoom (null for fitted) and the page in sight */
export interface Look {
  readonly book: number;
  readonly mode: PageMode;
  readonly zoom: number | null;
  readonly page: number;
}

export const NO_LOOK: Look = { book: 0, mode: 'continuous', zoom: null, page: 0 };

/* the room around a page and between pages, in pixels */
export const GAP = 16;

/* how far it zooms in and out, as a factor of the size the page has on paper */
export const LEAST = 0.2;

export const MOST = 4;

export const STEP = 1.2;

/* the button a context menu comes from, which also moves the pages where it is the button that moves a canvas */
export const CONTEXT_BUTTON = 2;

/* the pixels of a millimetre on a screen of 96 pixels to the inch: what 100% is */
export const PIXELS_PER_MM = 96 / 25.4;

/* the note, chord or rest under a point of the page, never the staff it is on: where the boxes of several are there, as
   a long rest's is over the notes of other voices, the smallest */
export function signAt(x: number, y: number): string | undefined {
  /* VexFlow lets few of its shapes take the pointer, so the signs are found by where they are drawn */
  const sheet = document.elementsFromPoint(x, y).find(element => element.classList.contains('me-sheet'));
  let best: { from: string; area: number } | undefined;
  for (const sign of sheet?.querySelectorAll('[data-from]:not([data-sign^="staff-"])') ?? []) {
    const box = sign.getBoundingClientRect();
    if (x < box.left - 2 || x > box.right + 2 || y < box.top - 2 || y > box.bottom + 2) {
      continue;
    }
    const area = box.width * box.height;
    if (!best || area < best.area) {
      best = { from: present(sign.getAttribute('data-from'), "sign.getAttribute('data-from')"), area };
    }
  }
  return best?.from;
}

/* marks the notes and chords that sound now, wherever they are drawn */
export const markSounding = (within: Element, heard: ReadonlySet<string>): void => {
  markAs(within, 'me-sounding', heard);
};

/* the page each note, chord and rest of an engraving is drawn on, by where it is written */
const pagesOfFroms = new WeakMap<Engraved, Map<string, number>>();

/* The page of the engraving that shows the music a place of the text starts, worked out once for each engraving. */
export function pageOfFrom(engraved: Engraved, from: string): number | undefined {
  let pages = pagesOfFroms.get(engraved);
  if (!pages) {
    const made = new Map<string, number>();
    const walk = (value: unknown, page: number): void => {
      if (Array.isArray(value)) {
        for (const one of value) {
          walk(one, page);
        }
      } else if (value && typeof value === 'object') {
        for (const [key, one] of Object.entries(value)) {
          if (key === 'from' && typeof one === 'string') {
            if (!made.has(one)) {
              made.set(one, page);
            }
          } else {
            walk(one, page);
          }
        }
      }
    };
    engraved.pages.forEach((page, index) => {
      page.systems.forEach(system => {
        walk(system.sign, index);
      });
    });
    pagesOfFroms.set(engraved, made);
    pages = made;
  }
  return pages.get(from);
}

/* Gives the signs written at froms a class, and takes it from the others; a beam has it where every note it joins
   has it. */
export function markAs(within: Element, name: string, froms: Iterable<string>): void {
  within.querySelectorAll(`.${name}`).forEach(one => {
    one.classList.remove(name);
  });
  for (const from of froms) {
    within.querySelectorAll(`[data-from="${CSS.escape(from)}"]:not([data-sign^="staff-"])`).forEach(one => {
      one.classList.add(name);
    });
  }
  for (const beam of within.querySelectorAll('.vf-beam[data-signs]')) {
    const svg = beam.closest('svg');
    const all = present(beam.getAttribute('data-signs'), "beam .getAttribute('data-signs')")
      .split(' ')
      .every(id => svg?.querySelector(`[data-sign="${id}"]`)?.classList.contains(name));
    if (all) {
      beam.classList.add(name);
    }
  }
}

/* what MusicPages is drawn with (useMusicPages) */
export type DrawnMusicPages =
  | {
      stop: 0;
    }
  | {
      stop: 1;
      failed: string;
    }
  | {
      stop: 2;
      host: ToolHost;
      item: Item;
      doc: { readonly text: string };
      picked: string;
      pick: (element: string) => void;
      look: Look;
      keep: (look: Look) => void;
      engraver: Engraving | undefined;
      sounding: boolean;
      setSounding: Dispatch<StateUpdater<boolean>>;
      room: RefObject<HTMLDivElement | null>;
      roomSize: { width: number; height: number };
      read: ScoreRead;
      books: Book[];
      bookIndex: number;
      engraved: Engraved | undefined;
      gaps: string[];
      froms: string[];
      follow: (heard: ReadonlySet<string>) => void;
      menu: (x: number, y: number, under: string | undefined) => void;
      keys: KeyScope;
    };
