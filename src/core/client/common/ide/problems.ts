/* The Problems tool window. */
import { h } from 'preact';
import { draw } from '../dom';
import { body } from './docks';
import { openAsText, openDoc } from './open';
import { Problems } from './problems.tsx';
import { own, state, update } from './state';
import { problemsNow } from './reported';

/* what this module keeps for itself and draws from; the part that draws it reads it */
const mine = own();

export function renderProblems(): void {
  mine.read();
  const found = problemsNow();
  draw(
    body('problems'),
    h(Problems, {
      found,
      shown: state.shownSeverities,
      toggle: severity => {
        update('shownSeverities', shown => void (shown[severity] = !shown[severity]));
        mine.changed();
      },
      /* the problem that is at that place now */
      open: at => {
        const problem = found[at];
        if (!problem) return;
        openDoc(problem.item, 'editor');
        /* a problem a tool found selects what it is about, once the tool shows the document */
        if (problem.select) setTimeout(problem.select);
      },
      /* what repairs the problem at that place */
      act: at => {
        const action = found[at]?.action;
        if (action) void openAsText(action.path);
      },
    }),
  );
}
