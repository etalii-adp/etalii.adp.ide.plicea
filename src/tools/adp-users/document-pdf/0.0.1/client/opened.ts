/* What the PDF document's tool is made of beside what it draws (opened.tsx): the PDF file it reads, where each passage is on
   the pages now, the ways to work (Select, Sentence and Paragraph), what a click, a selection and a right click do, and
   the Properties of a passage. */
import {
  type Doing,
  type MenuEntry,
  type Presence,
  type Shown,
  type Tool,
  type ToolboxGroup,
  selectEntry,
  toolBy,
  typed,
} from '../../../../../core/client/common/tool/kit';
import type { PdfDocument } from '../document';
import type { VNode } from 'preact';
import { KIND_LABELS, removePassages } from './operations';

/* what a collaboration of the document lets the tool ask and say, as the page's host has it */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}
export type PdfShown = Shown<PdfDocument> & { together?: Together };

export const SENTENCE = 'sentence';
export const PARAGRAPH = 'paragraph';
/* the ways to work, as the Toolbox shows them */
export const WAYS: readonly ToolboxGroup[] = [
  {
    title: 'Tools',
    entries: [
      selectEntry('Drag over the text to select it; a click selects a marked passage, a right click links it'),
      {
        id: SENTENCE,
        label: 'Sentence',
        icon: 'text',
        colour: 'amber',
        key: 'S',
        hint: 'Click a sentence to mark it, so that it can be linked',
      },
      {
        id: PARAGRAPH,
        label: 'Paragraph',
        icon: 'note',
        colour: 'amber',
        key: 'P',
        hint: 'Click a paragraph to mark it, so that it can be linked',
      },
    ],
  },
];

const EMPTY = (): PdfDocument => ({ pdf: '', passages: [] });

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith = ({ PdfView }: { PdfView: (props: PdfShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<PdfDocument>({
      View: given =>
        PdfView({
          ...given,
          together: {
            offer: () => host.collaboration.offer(given.item),
            presence: () => host.collaboration.presence(given.item),
            watch: changed => host.collaboration.watch(given.item, changed),
            report: what => {
              host.collaboration.report(given.item, what);
            },
            follow: id => {
              host.collaboration.follow(given.item, id);
            },
          },
        }),
      empty: EMPTY,
      ways: WAYS,
      selection: {
        all: doc => doc.passages.map(passage => passage.id),
        remove: (doc, elements) => {
          removePassages(doc, elements);
        },
      },
      sheet: (doc, element, { change, locked, item }) => {
        const passage = doc.passages.find(one => one.id === element);
        if (!passage) {
          return null;
        }
        return {
          icon: 'quote',
          colour: 'amber',
          title: passage.name,
          subtitle: KIND_LABELS[passage.kind],
          groups: [
            [
              'Passage',
              [
                [
                  'Name',
                  typed(
                    passage.name,
                    name =>
                      void change(to => {
                        const found = to.passages.find(one => one.id === element);
                        if (found) {
                          found.name = name.trim() || found.name;
                        }
                      }),
                    locked,
                  ),
                ],
                ['Page', String(passage.page)],
                ['Text', passage.quote],
                ['In', item.name],
              ],
            ],
            !locked && [
              'Change',
              [
                [
                  '',
                  {
                    action: 'Remove passage',
                    icon: 'x',
                    run: () =>
                      void change(to => {
                        removePassages(to, [element]);
                      }, ''),
                  },
                ],
              ],
            ],
          ],
        };
      },
    }),
  );

/* ---- the PDF file ------------------------------------------------------------------------------------------------ */

/* a point of a PDF, 1/72 of an inch, in pixels of the page at 100% */
export const POINT = 96 / 72;
/* two sizes nearer than this are drawn the same */
export const SAME_SCALE = 1e-6;
export const LEAST = 0.25;
export const MOST = 5;
export const STEP = 1.2;
/* the room around and between the pages, in pixels */
export const GAP = 16;
