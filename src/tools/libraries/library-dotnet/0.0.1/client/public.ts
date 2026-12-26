/* What the .NET library offers the pages of the .NET tools: what a page keeps of building, testing and running an item
   (runner.ts), debugging a project's program in the IDE (debug.ts), and how the bar of those actions is
   drawn (panes.tsx). */
export { dotnetOf, useDotnet, stateOf, watchRuns, saidOf } from './runner';
export type { DotnetRuns, DotnetState, Doing } from './runner';
export { RunBar } from './panes.tsx';
export { debugProject } from './debug';
export { defaultBuildType } from './build-type';
