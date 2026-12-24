/* The Problems tool window: what the storage found wrong with the project's files and what the tools reported, by
   severity, each opening what it is about. */
import { h } from 'preact';
import { draw, type PartOwn } from '../../../../../core/client/common/tool/kit';
import { page } from './reach';
import { problemsNow } from './reported';
import { Problems } from './window.tsx';

/* what this module keeps for itself and draws from; the part that draws it reads it */
let kept: PartOwn | undefined;

/* Draws the Problems window. */
export function renderProblems(): void {
  const reach = page();
  if (!reach) {
    return;
  }
  const mine = (kept ??= reach.own());
  mine.read();
  const found = problemsNow();
  draw(
    reach.windows.body('problems'),
    h(Problems, {
      found,
      shown: reach.state.shownSeverities,
      where: item =>
        reach.model
          .crumbsOf(item)
          .slice(1)
          .map(crumb => crumb.name),
      toggle: severity => {
        reach.update('shownSeverities', shown => void (shown[severity] = !shown[severity]));
        mine.changed();
      },
      /* the problem that is at that place now */
      open: at => {
        const problem = found[at];
        if (!problem) {
          return;
        }
        /* what a tool's check found at a place of a file opens that file as text there (etalii.adp spec 117, FR-013) */
        if (problem.line && problem.action) {
          return void reach.openAsText(problem.action.path, { line: problem.line, column: problem.column });
        }
        reach.open(problem.item, 'editor');
        /* a problem a tool found selects what it is about, once the tool shows the document */
        if (problem.select) {
          setTimeout(problem.select);
        }
      },
      /* what repairs the problem at that place */
      act: at => {
        const problem = found[at];
        if (problem?.step) {
          problem.step.run();
          return;
        }
        if (problem?.action) {
          void reach.openAsText(
            problem.action.path,
            problem.line ? { line: problem.line, column: problem.column } : undefined,
          );
        }
      },
    }),
  );
}
