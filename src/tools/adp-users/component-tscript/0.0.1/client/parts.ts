/* What the check of a component's types came to, in the few words that stand at the right of the breadcrumbs over its
   canvas, and beside them what installs and builds it there, or why that cannot be done here (etalii.adp spec 124,
   FR-002, FR-015, FR-018). */
import { h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { OutputPane, useNode, type NodeRuns } from '../../../../libraries/library-nodejs/0.0.1/client/public';
import type { Buildable, Possible } from '../service/calls/calls';
import type { Item, ItemChecked, ToolHost } from '../../../../../core/client/common/tool/kit';
import { kind } from '../tool';

/** The type the service of the tool is called by, for what it tells of a build. */
export const TYPE = `adp/${kind.called}`;

export interface Said {
  readonly words: string;
  readonly icon: string;
  readonly colour: string;
  readonly title: string;
}

const counted = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;

/** The words for a check; none where there is nothing to say, as of a component without a TypeScript file. */
export function saidOf(checked: ItemChecked | undefined): Said | undefined {
  if (!checked) {
    return undefined;
  }
  const { state, errors, warnings, by } = checked;
  if (state === 'off') {
    return { words: 'Types not checked', icon: 'info', colour: 'muted', title: 'Switched off. Open the settings' };
  }
  if (state === 'waiting' || state === 'checking') {
    return { words: 'Checking types', icon: 'clock', colour: 'muted', title: 'The compiler is at work' };
  }
  if (state === 'failed') {
    return {
      words: 'Types could not be checked',
      icon: 'warning',
      colour: 'yellow',
      title: 'The Problems say why. Open the Problems',
    };
  }
  if (!by) {
    return undefined;
  }
  const found = [
    ...(errors ? [counted(errors, 'error')] : []),
    ...(warnings ? [counted(warnings, 'warning')] : []),
  ].join(', ');
  return {
    words: `${found || 'No errors'} · ${by}`,
    icon: errors ? 'error' : warnings ? 'warning' : 'check',
    colour: errors ? 'red' : warnings ? 'yellow' : 'green',
    title: 'Open the Problems',
  };
}

/** What the state of the check shows, and what choosing it does. */
export function useTypesChecked(item: Item, host: ToolHost): { said: Said | undefined; choose: () => void } {
  const [checked, set] = useState(() => host.problems.checked(item));
  useEffect(
    () =>
      host.problems.onChecked(() => {
        set(host.problems.checked(item));
      }),
    [item, host],
  );
  return {
    said: saidOf(checked),
    choose: () => {
      if (checked?.state === 'off') {
        host.settings.open(kind.label);
      } else {
        host.problems.show();
      }
    },
  };
}

/** What a button that installs or builds shows: whether it can be pressed, and what it says when it is pointed at. */
export interface Button {
  readonly off: boolean;
  readonly title: string;
  press: (button: HTMLElement) => void;
}
/** What the installing and the building of a component show. */
export interface Building {
  /* whether the buttons show: a guest of a collaboration builds nothing on the host's computer, so its service answers
     nothing of it (FR-021) */
  readonly offered: boolean;
  readonly install: Button;
  readonly build: Button;
  /* stops what runs; none where nothing does */
  readonly stop?: () => void;
  /* how the last installation or build went, or that one runs; none before the first */
  readonly said?: Said;
  output: (button: HTMLElement) => void;
}

/** The words for what is installed or built now, or was last. */
export function doneOf(runs: Pick<NodeRuns, 'doing' | 'last' | 'built' | 'stopped' | 'compiler'>): Said | undefined {
  const title = 'Show what it wrote';
  if (runs.doing === 'install' || runs.doing === 'build') {
    return { words: runs.doing === 'install' ? 'Installing' : 'Building', icon: 'clock', colour: 'muted', title };
  }
  if (!runs.last) {
    return undefined;
  }
  const what = runs.last === 'install' ? 'Install' : 'Build';
  if (runs.stopped) {
    return { words: `${what} stopped`, icon: 'stop', colour: 'muted', title };
  }
  return runs.built
    ? {
        words: runs.last === 'install' ? 'Installed' : 'Built',
        icon: 'check',
        colour: 'green',
        title: runs.compiler ? `Built with TypeScript ${runs.compiler}. ${title}` : title,
      }
    : { words: `${what} failed`, icon: 'error', colour: 'red', title };
}

/* what the last installation or build wrote, as it comes, in the popup under a button */
const Output = ({ item, host }: { item: Item; host: ToolHost }) => {
  const runs = useNode(host, item, TYPE);
  return h('div', { class: 'menu component-output' }, h(OutputPane, { lines: runs.output, clear: runs.clear }));
};

/** What the buttons beside the state of the check show and do. */
export function useBuilding(item: Item, host: ToolHost): Building {
  const runs = useNode(host, item, TYPE);
  const [possible, set] = useState<Possible>();
  /* asked again as its package.json changes, which starts no program */
  const text = host.hierarchy.file(item, 'package.json')?.text;
  useEffect(() => {
    let here = true;
    host.service.call<Possible>(item, 'possible').then(
      answer => {
        if (here) {
          set(answer);
        }
      },
      () => undefined,
    );
    return () => {
      here = false;
    };
  }, [item.id, text, host]);
  const output = (button: HTMLElement): void => {
    const { left, bottom } = button.getBoundingClientRect();
    host.shell.popup(() => h(Output, { item, host }), left, bottom + 3);
  };
  const busy = runs.doing !== null;
  const button = (what: string, can: Buildable | undefined, start: () => Promise<boolean>): Button => ({
    off: busy || !can || !!can.why,
    title: can?.why ? `${what}. ${can.why}` : what,
    press: from => {
      if (can?.why) {
        /* the line is told under the button, with the way to the settings where one of them would help */
        const { left, bottom } = from.getBoundingClientRect();
        host.shell.menu(
          [
            { heading: can.why },
            ...(can.settings
              ? [
                  {
                    label: 'Open the Settings of Node.js',
                    action: () => {
                      host.settings.open('Node.js');
                    },
                  },
                ]
              : []),
          ],
          left,
          bottom + 3,
        );
      } else if (can && !busy) {
        void start();
        output(from);
      }
    },
  });
  return {
    offered: !!possible,
    install: button('Install its packages', possible?.install, runs.install),
    build: button('Build', possible?.build, runs.build),
    stop: runs.working ? runs.stop : undefined,
    said: doneOf(runs),
    output,
  };
}
