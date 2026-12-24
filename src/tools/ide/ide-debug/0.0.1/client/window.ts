/* The Debug tool window: what is debugged now, stepped from its bar, with the call stack, the variables, what the
   program wrote and the breakpoints of the project. */
import { h } from 'preact';
import { draw } from '../../../../../core/client/common/tool/kit';
import { changed, page, read } from './reach';
import {
  allBreakpoints,
  chooseFrame,
  clearOutput,
  debugged,
  removeBreakpoint,
  step,
  stop,
  toggleScope,
  toggleVariable,
} from './session';
import { Debug } from './window.tsx';
import type { Shown } from './window-shared';

/* the tab that shows: the console where nothing stopped yet and the program wrote something */
let shown: Shown = 'debugger';

/* Draws the Debug window: the threads, the stack and the variables of the program that is debugged. */
export function renderDebug(): void {
  const reach = page();
  if (!reach) {
    return;
  }
  read();
  draw(
    reach.windows.body('debug'),
    h(Debug, {
      debugged: debugged(),
      shown,
      breakpoints: allBreakpoints(),
      tab: to => {
        shown = to;
        changed();
      },
      step,
      stop,
      frame: chooseFrame,
      scope: reference => void toggleScope(reference),
      variable: reference => void toggleVariable(reference),
      open: (address, line) => void reach.openAsText(address, { line }),
      remove: removeBreakpoint,
      clear: clearOutput,
    }),
  );
}
