/* The parts the designer of a knowledge table is drawn with, whichever part of it draws: what a type of property is
   called and its sign, the colours of the options, what the table is drawn with, and what a press that becomes a
   drag, a menu under a button, a field that is typed in at once and the handle of a line do. */
import type { VNode } from 'preact';
import type { MenuEntry, ToolHost } from '../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { dragAmong, menuUnder, wasDragged } from './parts';

/* The handle of a line that has a place among others: dragged, it takes the line to another place, and pressed, it
   opens the menu that moves the line too. */
export const Handle = ({
  host,
  lines,
  done,
}: {
  host: ToolHost;
  lines: () => MenuEntry[];
  done: (after: string | undefined) => void;
}): VNode => (
  <button
    class="ib km-grip"
    title="Drag to another place, or press for the menu"
    onPointerDown={event => {
      dragAmong(event, event.currentTarget.parentElement, false, done);
    }}
    onClick={event => {
      if (!wasDragged()) {
        menuUnder(host, event.currentTarget, lines());
      }
    }}
  >
    {ico('more')}
  </button>
);
