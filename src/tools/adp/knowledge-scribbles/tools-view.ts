/* Diagram: Scribbles, a surface without an edge to draw on. */
import { keep, state } from '../../../ide/state';
import { editor } from '../../../ide/tools/shared';
import { Scribbles } from './tools-view.tsx';
import type { ScribblesDocument } from './tools-document';

export const view = editor<ScribblesDocument>({
  /* where the surface of a document was left is of the window, by the id of the document: it is kept with the
     window's own state, as the view of a level is, and not in the document's file */
  View: shown =>
    Scribbles({
      ...shown,
      left: state.views[shown.item.id],
      leave: to => {
        state.views[shown.item.id] = to;
        keep();
      },
    }),
  empty: () => ({ objects: [] }),
  /* nothing of a drawing is marked yet */
  sheet: () => null,
});

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;
