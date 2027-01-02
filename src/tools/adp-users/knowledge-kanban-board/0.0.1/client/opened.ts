/* The tool of a Kanban board, as the document area opens it: what it shows, what it offers, and what its keys and the
   Properties change. */
import { type Tool, togetherOf, toolBy } from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import type { KanbanDocument } from '../document';
import { newEmptyFile } from '../disk/starter';
import { removeParts } from '../format/operations';
import { matches } from '../format/search';
import { followParts } from './follow';
import { OFFERS, addOffered } from './offers';
import { severalOf, sheetOf } from './sheets';
import type { BoardShown } from './use-board';

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith = ({ Kanban }: { Kanban: (props: BoardShown) => VNode }): Tool =>
  toolBy(host => {
    /* what a document that is drawn is searched for, so that Select All takes nothing that does not show */
    const words = new WeakMap<object, string>();
    return host.shell.editor<KanbanDocument>({
      View: given =>
        Kanban({
          ...given,
          together: togetherOf(host, given.item),
          searched: (doc, said) => void words.set(doc, said),
        }),
      empty: newEmptyFile,
      follow: followParts,
      onto: 'the board',
      offers: [{ title: 'Kanban board', entries: OFFERS }],
      shadows: true,
      selection: {
        all: doc => doc.items.filter(item => matches(item, words.get(doc) ?? '')).map(item => item.id),
        remove: removeParts,
        several: severalOf,
      },
      add: addOffered,
      sheet: (doc, element, sheets) => sheetOf(host, doc, element, sheets),
    });
  });
