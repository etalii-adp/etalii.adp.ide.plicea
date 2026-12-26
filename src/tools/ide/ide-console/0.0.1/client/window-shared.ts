/* What window.tsx and the module that draws it both use, without markup: what the window is given, and the words for how
   far an output is. */
import type { Output, Pane } from './outputs';
import type { FileLink } from './lines';

/** What the window does. */
export interface Does {
  choose: (tab: number) => void;
  close: (tab: number) => void;
  menu: (event: MouseEvent, tab: number) => void;
  split: (tab: number) => void;
  pin: (tab: number) => void;
  clear: (tab: number) => void;
  wrap: () => void;
  open: (output: Output, link: FileLink) => void;
  splits: (tab: number) => boolean;
}
export interface Shows extends Does {
  readonly panes: readonly Pane[];
  readonly outputs: ReadonlyMap<number, Output>;
  readonly wraps: boolean;
}

/** How far an output is, in words, with the icon and the colour that say it. */
export function stateSaid({ state, code }: Pick<Output, 'state' | 'code'>): {
  readonly words: string;
  readonly icon: string;
  readonly colour: string;
} {
  switch (state) {
    case 'running':
      return { words: 'Running', icon: 'play', colour: 'c-green' };
    case 'stopped':
      return { words: 'Stopped', icon: 'stop', colour: '' };
    case 'refused':
      return { words: 'Could not run', icon: 'error', colour: 'c-red' };
    case 'ended':
      return code === undefined || code === 0
        ? { words: code === undefined ? 'Ended' : 'Ended with exit code 0', icon: 'check', colour: 'c-green' }
        : { words: `Ended with exit code ${code}`, icon: 'error', colour: 'c-red' };
  }
}
