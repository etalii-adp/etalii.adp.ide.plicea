/* The Console tool window: the outputs of what the tools build, test and run, in tabs, and the panes beside each other
   they stand in, with the menu of a tab and what is asked where one that runs is closed. */
import { h } from 'preact';
import { draw } from '../../../../../core/client/common/tool/kit';
import { hearAll } from './hearing';
import { addressIn } from './lines';
import * as outputs from './outputs';
import { page } from './reach';
import { ConsoleWindow } from './window.tsx';

/* closes tabs; where one of them is of something that runs, a person says whether that is stopped */
function closeTabs(tabs: readonly number[]): void {
  const reach = page();
  const all = outputs.shown().outputs;
  const running = tabs.filter(tab => all.get(tab)?.state === 'running');
  if (!reach || !running.length) {
    outputs.close(tabs);
    return;
  }
  const one = all.get(running[0] ?? 0);
  reach.popups.dialog(
    running.length === 1 ? `Close ${one?.title}?` : `Close ${running.length} outputs?`,
    h('p', {}, running.length === 1 ? 'It is still running.' : 'They are still running.'),
    'Stop and Close',
    () => {
      for (const tab of running) {
        all.get(tab)?.stop?.();
        outputs.leave(tab);
      }
      outputs.close(tabs);
    },
    'Cancel',
    {
      label: 'Close and Leave Running',
      action: () => {
        for (const tab of running) {
          outputs.leave(tab);
        }
        outputs.close(tabs);
      },
    },
  );
}

/* the menu of a tab, as the Run tool window of a JetBrains IDE offers it */
function tabMenu(event: MouseEvent, tab: number): void {
  const { panes, outputs: all } = outputs.shown();
  const pane = panes.find(one => one.tabs.includes(tab));
  if (!pane) {
    return;
  }
  const others = pane.tabs.filter(one => one !== tab);
  event.preventDefault();
  outputs.choose(tab);
  page()?.popups.menu(
    [
      {
        label: 'Close Tab',
        icon: 'x',
        action: () => {
          closeTabs([tab]);
        },
      },
      {
        label: 'Close Other Tabs',
        icon: 'x',
        disabled: !others.length,
        action: () => {
          closeTabs(others);
        },
      },
      {
        label: 'Close All Tabs',
        icon: 'x',
        action: () => {
          closeTabs(pane.tabs);
        },
      },
      '-',
      {
        label: 'Pin Tab',
        icon: 'pin',
        checked: !!all.get(tab)?.pinned,
        action: () => {
          outputs.pin(tab);
        },
      },
      '-',
      {
        label: 'Split and Move Right',
        icon: 'split',
        disabled: outputs.splits(tab) ? false : 'Stands alone',
        action: () => {
          outputs.split(tab);
        },
      },
      {
        label: 'Unsplit',
        icon: 'window',
        disabled: panes.length < 2,
        action: () => {
          outputs.unsplit(tab);
        },
      },
    ],
    event.clientX,
    event.clientY,
  );
}

/* Draws the Console: every pane with its tabs and what the chosen one shows. */
export function renderConsole(): void {
  const reach = page();
  if (!reach) {
    return;
  }
  hearAll();
  draw(
    reach.windows.body('console'),
    h(ConsoleWindow, {
      ...outputs.shown(),
      wraps: outputs.wraps(),
      choose: outputs.choose,
      close: tab => {
        closeTabs([tab]);
      },
      menu: tabMenu,
      split: outputs.split,
      splits: outputs.splits,
      pin: outputs.pin,
      clear: outputs.clear,
      wrap: outputs.wrap,
      open: (output, link) => {
        const address = addressIn(output.place, link.path);
        if (address) {
          void reach.openAsText(address, { line: link.line, column: link.column });
        }
      },
    }),
  );
}
