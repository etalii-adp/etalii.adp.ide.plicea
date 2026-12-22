/* What a tool that debugs a program shares with the IDE's debugging on both sides (Peter, 2026-12-21: "all specifics
   should come from the tool"): the debugger is spoken to in the Debug Adapter Protocol (dap.ts), whichever program it
   is, and what it tells is told to the pages under the topic DEBUG, by the session it is told in. A tool hands its
   debugger to the service's sessions (sessions.ts), which also say to the agent what a build, a run of tests and a
   program came to (programs.ts); the page connects the Debug window to a session (client/public.ts). Files are named between a page, the agent and the service by their address from the project's
   root, with forward slashes, never by a path of the computer the program runs on. */
export * from './dap';
export * from './told';
export * from './sessions';
export * from './programs';
