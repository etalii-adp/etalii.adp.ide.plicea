/* What window.tsx and the module that draws it both use, without markup: the steps of the bar, each with what it is
   called, its icon and when it can be taken. */

/** A step of the bar. */
export type Step = 'resume' | 'pause' | 'stepOver' | 'stepInto' | 'stepOut';
/** The tab of the window that shows. */
export type Shown = 'debugger' | 'console' | 'breakpoints';

/* when a step can be taken: while the program is stopped, while it runs, or either */
export const STEPS: ReadonlyArray<readonly [step: Step, label: string, icon: string, when: 'stopped' | 'running']> = [
  ['resume', 'Resume Program', 'play', 'stopped'],
  ['pause', 'Pause Program', 'pause', 'running'],
  ['stepOver', 'Step Over', 'redo', 'stopped'],
  ['stepInto', 'Step Into', 'down', 'stopped'],
  ['stepOut', 'Step Out', 'up', 'stopped'],
];
