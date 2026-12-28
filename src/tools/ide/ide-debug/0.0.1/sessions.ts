/* The programs the tools debug, as the service keeps them (Peter, 2026-12-21: "all specifics should come from the tool",
   and the agent debugs as a person does): a tool hands a launcher that starts its debugger for the program of an item
   (DebugLauncher), and gets the calls its page debugs with (debug, debugAsk, debugStop) and those the agent a person set
   debugs with (debug_start to debug_stop), all of them generic. A session is kept here, whoever started it, with where
   its program stopped and what it wrote, so that the agent is answered in words: where it stopped, the line, the call
   stack and the variables there. What the debugger tells is told to the pages under the topic DEBUG.

   A debugger is spoken to in the Debug Adapter Protocol, as every debugger is here: netcoredbg speaks it itself, and the
   inspector of Node.js is spoken to in it by its tool (library-nodejs). Files are named by their address from the
   project's root, with forward slashes; the paths of the computer stay here and in the tool. */
import type { ToolCall, ToolCalls } from '../../../../core/platform/service/tool-call';
import type { ToolDeclaring } from '../../../../core/platform/service/tool-service';
import { DEBUG_ASKS, type DebugAsk, type DebugStarted } from './told';
import { ignored } from '../../../../core/log';
import { debugRunningCalls } from './sessions/debug-running';
import { debugValueCalls } from './sessions/debug-values';
import { args, LINES, SESSION } from './sessions/debug-said';
import {
  keptSessions,
  sessionWith,
  type DebugLauncher,
  started,
  asked,
  stopped,
  sessionOf,
} from './sessions/debug-kept';
export {
  type Debugger,
  type DebugLauncher,
  type DebugTelling,
  withAddress,
  addressIn,
  pathOf,
  pathIn,
} from './sessions/debug-kept';

/** The calls the page of a tool debugs the program of an item with: debug starts it under the tool's debugger,
    debugAsk asks the debugger, debugStop ends it. */
export function debugCalls(tool: ToolDeclaring, launcher: DebugLauncher): ToolCalls {
  const debug: ToolCall<Record<string, unknown>, DebugStarted> = {
    title: `Debug ${launcher.what}`,
    arguments: args(launcher.arguments ?? {}, launcher.required),
    async run(given, host) {
      const session = await started(launcher, tool, given, host, 'page');
      return { session: session.id, program: session.program };
    },
  };
  const debugAsk: ToolCall<
    {
      session: string;
      command: DebugAsk;
      thread?: number;
      frame?: number;
      reference?: number;
      address?: string;
      lines?: number[];
      expression?: string;
    },
    unknown
  > = {
    title: 'Ask the debugger of a program that is debugged',
    arguments: args(
      {
        session: { ...SESSION, description: 'The session the program is debugged in, as debug answered it.' },
        command: { type: 'string', description: 'What is asked of the debugger.', enum: DEBUG_ASKS },
        thread: { type: 'integer', description: 'The thread it is asked of, as the debugger numbers it.', minimum: 0 },
        frame: { type: 'integer', description: 'The frame of the call stack it is asked of.', minimum: 0 },
        reference: {
          type: 'integer',
          description: 'The variables asked for, by the reference the debugger gave them.',
          minimum: 0,
        },
        address: {
          type: 'string',
          description: "The file the breakpoints are of, by its address from the project's root.",
          minLength: 1,
          maxLength: 1000,
        },
        lines: { ...LINES, description: 'The lines of the file the breakpoints are on, from 1.' },
        expression: { type: 'string', description: 'What is evaluated.', minLength: 1, maxLength: 2000 },
      },
      ['session', 'command'],
    ),
    run: ({ session, command, ...given }) => asked(sessionOf(session), command, given),
  };
  const debugStop: ToolCall<{ session: string }, { stopped: boolean }> = {
    title: 'Stop debugging a program',
    arguments: args({ session: { ...SESSION, description: 'The session the program is debugged in.' } }, ['session']),
    async run({ session }) {
      const one = sessionWith(session);
      if (!one) {
        return { stopped: false };
      }
      await stopped(one);
      return { stopped: true };
    },
  };
  return { debug, debugAsk, debugStop, ...agentCalls(tool, launcher) };
}

/* The calls the agent a person set debugs with (ToolCall.agent), named after the tool's agent form: they start a
   session with breakpoints, wait for the program to stop, step it, read its call stack and variables, evaluate, and
   stop it, and answer each in words, with where the program is afterwards. */
function agentCalls(tool: ToolDeclaring, launcher: DebugLauncher): ToolCalls {
  const {
    debug_start,
    debug_wait,
    debug_continue,
    debug_step,
    debug_pause,
    debug_breakpoints,
    debug_stack,
    debug_variables,
  } = debugRunningCalls(tool, launcher);
  const { debug_evaluate, debug_stop } = debugValueCalls();
  return {
    debug_start,
    debug_wait,
    debug_continue,
    debug_step,
    debug_pause,
    debug_breakpoints,
    debug_stack,
    debug_variables,
    debug_evaluate,
    debug_stop,
  };
}

/** Ends every program that is debugged, as when the tool that debugs them is unloaded. */
export async function stopEveryDebugging(): Promise<void> {
  await Promise.all(keptSessions().map(one => stopped(one).catch(ignored('ide-debug/sessions'))));
}
