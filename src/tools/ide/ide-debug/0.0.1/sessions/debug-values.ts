/* The agent's functions that work out a value in a program that is debugged, and stop it. */
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import { FRAME, SESSION, args, framesOf, short, threadOf } from './debug-said';
import { asked, endOf, endedSaid, sessionOf, sessionWith, stopped } from './debug-kept';

/** What the rest of it takes of this. */
export interface DebugValueCallsParts {
  readonly debug_evaluate: ToolCall<{ session: string; expression: string; frame?: number }, string>;
  readonly debug_stop: ToolCall<{ session: string }, string>;
}

/** The agent's functions that work out a value in a program that is debugged, and stop it. */
export function debugValueCalls(): DebugValueCallsParts {
  const debug_evaluate: ToolCall<{ session: string; expression: string; frame?: number }, string> = {
    title: 'Evaluate an expression in a program that stopped',
    arguments: args(
      {
        session: SESSION,
        expression: {
          type: 'string',
          description: 'What to evaluate, in the language of the program, as a variable, a member or a call.',
          minLength: 1,
          maxLength: 2000,
        },
        frame: FRAME,
      },
      ['session', 'expression'],
    ),
    async run({ session: id, expression, frame }, host) {
      const session = sessionOf(id, host.item);
      if (session.state !== 'stopped') {
        throw new Error('The program has not stopped: an expression is evaluated where it stopped.');
      }
      const at = frame ?? (await framesOf(session, threadOf(session)))[0]?.id;
      const answer = (await asked(session, 'evaluate', { expression, ...(at === undefined ? {} : { frame: at }) })) as {
        result?: string;
        type?: string;
        variablesReference?: number;
      };
      return `${expression}${answer.type ? ` (${answer.type})` : ''} = ${short(answer.result ?? '')}${answer.variablesReference ? ` [reference ${answer.variablesReference}]` : ''}`;
    },
    agent: {
      description:
        'Evaluates an expression where the program stopped, in a frame of its call stack, and says its value. A call it makes runs in the program.',
      meta: {
        title: 'Evaluate an expression',
        effect: { does: 'reads' },
        examples: [{ session: 'the session', expression: 'items.Count' }],
      },
      said: answer => answer,
    },
  };
  const debug_stop: ToolCall<{ session: string }, string> = {
    title: 'Stop debugging a program for the agent',
    arguments: args({ session: SESSION }, ['session']),
    async run({ session: id }, host) {
      const session = sessionWith(id);
      if (!session || session.item !== host.item) {
        return endedSaid(id) ?? 'That program is no longer debugged.';
      }
      await stopped(session);
      endOf(session);
      return `Debugging ended. ${endedSaid(id) ?? ''}`.trim();
    },
    agent: {
      description: 'Ends the program that is debugged, and its debugger.',
      meta: { title: 'Stop debugging', effect: { does: 'removes' } },
      said: answer => answer,
    },
  };
  return { debug_evaluate, debug_stop };
}
