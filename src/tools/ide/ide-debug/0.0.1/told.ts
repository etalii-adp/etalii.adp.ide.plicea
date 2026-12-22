/* What the IDE's debugging and a tool's page and service call the things of a program that is debugged, on both sides. */

/** What the pages are told of a program that is debugged: what the debugger said, by the session it said it in. */
export interface DebugTold {
  readonly session: string;
  readonly event: string;
  readonly body: unknown;
}
/** A program that was started to be debugged, by the session it is told under. */
export interface DebugStarted {
  readonly session: string;
  readonly program: string;
}
export const DEBUG = 'debug';

/** What a page may ask a debugger that runs (debugAsk): the requests of the protocol it needs, with what they take. */
export const DEBUG_ASKS = [
  'setBreakpoints',
  'configurationDone',
  'threads',
  'stackTrace',
  'scopes',
  'variables',
  'evaluate',
  'continue',
  'pause',
  'next',
  'stepIn',
  'stepOut',
] as const;
export type DebugAsk = (typeof DEBUG_ASKS)[number];
