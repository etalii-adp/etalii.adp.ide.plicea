/* The Problems tool window. */
import { h } from 'preact';
import { draw } from '../dom';
import { body } from './docks';
import { openAsText, openDoc } from './open';
import { Problems } from './problems.tsx';
import { own, state, update } from './state';
import { project } from './storage';

/* what this module keeps for itself and draws from; the part that draws it reads it */
const mine = own();

export function renderProblems(): void {
  mine.read();
  draw(
    body('problems'),
    h(Problems, {
      found: project.status.problems,
      shown: state.shownSeverities,
      toggle: severity => {
        update('shownSeverities', shown => void (shown[severity] = !shown[severity]));
        mine.changed();
      },
      /* the problem that is at that place now */
      open: at => {
        const problem = project.status.problems[at];
        if (problem) openDoc(problem.item, 'editor');
      },
      /* what repairs the problem at that place */
      act: at => {
        const action = project.status.problems[at]?.action;
        if (action) void openAsText(action.path);
      },
    }),
  );
}
