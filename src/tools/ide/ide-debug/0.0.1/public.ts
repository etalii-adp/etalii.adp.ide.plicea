/* What a tool that debugs a program shares with the IDE's debugging on both sides (Peter, 2026-12-21: "all specifics
   should come from the tool"): the debugger is spoken to in the Debug Adapter Protocol (dap.ts), whichever program it
   is, and what it tells is told to the pages under the topic DEBUG, by the session it is told in. A tool hands its
   debugger to the service's sessions (sessions.ts), which also say to the agent what a build, a run of tests and a
   program came to (programs.ts); the page connects the Debug window to a session (client/public.ts). Files are named between a page, the agent and the service by their address from the project's
   root, with forward slashes, never by a path of the computer the program runs on. */
export { DapClient, dapFrame, type DapMessage, DapReader } from './dap';
export { DEBUG, DEBUG_ASKS, type DebugAsk, type DebugStarted, type DebugTold } from './told';
export {
  addressIn,
  debugCalls,
  type Debugger,
  type DebugLauncher,
  type DebugTelling,
  pathIn,
  pathOf,
  stopEveryDebugging,
  withAddress,
} from './sessions';
export {
  type BuiltFor,
  builtSaid,
  MOST_RUN_S,
  ranFor,
  type RanFor,
  ranSaid,
  RUN_S,
  type TestedFor,
  testedSaid,
  TESTS_ASKED,
  type TestsAsked,
  type TestsIn,
  testsSaid,
} from './programs';
