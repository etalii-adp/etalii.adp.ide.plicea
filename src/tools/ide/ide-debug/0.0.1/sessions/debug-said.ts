/* What the agent is told of a session of the debugger, and what its functions are asked with. */
import type { AgentParameters } from '../../../../../core/platform/service/agent';
import { type Session, asked, endedSaid, heardSaid, type DebugLauncher, settled } from './debug-kept';

/* how long the agent waits for a program to stop by default, and at most */
export const WAIT_S = 30;

export const MOST_WAIT_S = 600;

/* the frames of the call stack, the variables of a scope and the characters of a value the agent is told */
export const MOST_FRAMES = 30;

export const MOST_VARIABLES = 60;

export const MOST_VALUE = 300;

export const args = (properties: AgentParameters['properties'], required: readonly string[] = []): AgentParameters => ({
  type: 'object',
  properties,
  required,
});

export const SESSION = {
  type: 'string',
  description: 'The session the program is debugged in, as debug_start answered it.',
  minLength: 1,
  maxLength: 80,
} as const;

export const THREAD = {
  type: 'integer',
  description: 'The thread, as the debugger numbers it; the one that stopped where none is given.',
  minimum: 0,
} as const;

export const FRAME = {
  type: 'integer',
  description: 'The frame of the call stack, by the id debug_stack gives it; the top one where none is given.',
  minimum: 0,
} as const;

export const SECONDS = {
  type: 'integer',
  description: `How long to wait for the program to stop at a breakpoint or end, in seconds; ${WAIT_S} where none is given.`,
  minimum: 1,
  maximum: MOST_WAIT_S,
} as const;

export const FILE = {
  type: 'string',
  description: "The file, by its path from the project's root with forward slashes, as list_items shows it.",
  minLength: 1,
  maxLength: 1000,
} as const;

export const LINES = {
  type: 'array',
  description: 'The lines of the file, from 1.',
  items: { type: 'integer', minimum: 1 },
  maxItems: 1000,
} as const;

/* a value as the agent is told it: short enough to read */
export const short = (value: string): string =>
  value.length > MOST_VALUE ? `${value.slice(0, MOST_VALUE - 3)}...` : value;

export interface Frame {
  readonly id: number;
  readonly name: string;
  readonly line: number;
  readonly source?: { readonly path?: string; readonly address?: string };
}

/* a frame of the call stack in words: its function, its file and line */
export const frameSaid = (frame: Frame): string =>
  `${frame.name} at ${frame.source?.address ?? frame.source?.path ?? 'code without a file'}:${frame.line} (frame ${frame.id})`;

/* the text of a line of a file of this computer, where it can be read */
export async function lineOf(session: Session, path: string | undefined, line: number): Promise<string | undefined> {
  if (!path) {
    return undefined;
  }
  try {
    const text = new TextDecoder().decode(await session.io.files.read(path));
    return text.split(/\r?\n/)[line - 1]?.trim();
  } catch {
    return undefined;
  }
}

/* the frames of a thread's call stack */
export async function framesOf(session: Session, thread: number): Promise<Frame[]> {
  const answer = (await asked(session, 'stackTrace', { thread })) as { stackFrames?: Frame[] };
  return answer.stackFrames ?? [];
}

/* where a session's program is, in words: where it stopped, the line and the call stack there, or that it runs or
   ended, and what it wrote since the agent was last told */
export async function stateSaid(session: Session, waited?: number): Promise<string> {
  if (session.state === 'ended') {
    return endedSaid(session.id) ?? 'The program ended.';
  }
  if (session.state === 'running' || !session.stopped) {
    return `The program runs${waited ? `: it did not stop within ${waited} seconds` : ''}. debug_wait waits for it to stop at a breakpoint, debug_pause pauses it, and debug_stop ends it.${heardSaid(session)}`;
  }
  const { thread, reason, text } = session.stopped;
  const frames = await framesOf(session, thread).catch(() => []);
  const top = frames[0];
  const line = top ? await lineOf(session, top.source?.path, top.line) : undefined;
  const why = `${reason}${text ? `: ${text}` : ''}`;
  return [
    top
      ? `The program stopped (${why}) in thread ${thread}, at ${frameSaid(top)}.`
      : `The program stopped (${why}) in thread ${thread}.`,
    line ? `The line: ${line}` : '',
    frames.length > 1
      ? `The call stack:\n${frames
          .slice(0, MOST_FRAMES)
          .map(one => `- ${frameSaid(one)}`)
          .join('\n')}`
      : '',
    'debug_variables reads the variables there, debug_evaluate evaluates an expression, and debug_step and debug_continue go on.',
  ]
    .filter(Boolean)
    .join('\n')
    .concat(heardSaid(session));
}

/* refuses a file breakpoints are not set in, by its ending */
export function takenIn(launcher: DebugLauncher, file: string): void {
  if (!launcher.takes.some(ending => file.toLowerCase().endsWith(ending))) {
    throw new Error(
      `${file} takes no breakpoints: ${launcher.what} is debugged in ${launcher.takes.join(', ')} files.`,
    );
  }
}

/* sets the breakpoints of a file, in words: on which lines the debugger found code */
export async function breakpointsSaid(
  session: Session,
  launcher: DebugLauncher,
  file: string,
  lines: readonly number[],
): Promise<string> {
  takenIn(launcher, file);
  const answer = (await asked(session, 'setBreakpoints', { address: file, lines })) as {
    breakpoints?: Array<{ verified?: boolean; line?: number }>;
  };
  if (!lines.length) {
    return `No breakpoints in ${file}.`;
  }
  const points = lines.map((line, at) => ({ line, verified: !!answer.breakpoints?.[at]?.verified }));
  const found = points.filter(one => one.verified).map(one => one.line);
  const waiting = points.filter(one => !one.verified).map(one => one.line);
  return [
    `Breakpoints in ${file} on line ${lines.join(', ')}.`,
    found.length && waiting.length ? `The debugger found code on line ${found.join(', ')}.` : '',
    waiting.length
      ? `On line ${waiting.join(', ')} it found no code yet: it stops there once that code is loaded, if the line holds code.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
}

export interface Breakpoints {
  readonly file: string;
  readonly lines: readonly number[];
}

/* the thread a step or a continue is of: the one given, else the one that stopped */
export const threadOf = (session: Session, thread?: number): number => thread ?? session.stopped?.thread ?? 0;

/* lets a program that stopped go on, by a step or until it stops again, and says where it is then */
export async function goneOn(
  session: Session,
  command: 'continue' | 'next' | 'stepIn' | 'stepOut',
  thread: number | undefined,
  seconds: number,
): Promise<string> {
  if (session.state !== 'stopped') {
    throw new Error('The program has not stopped: debug_pause pauses it, debug_wait waits for it to stop.');
  }
  await asked(session, command, { thread: threadOf(session, thread) });
  await settled(session, seconds);
  return stateSaid(session, seconds);
}

/* the variables of a reference in words, each with its type, its value and its own reference where it has members */
export async function variablesSaid(session: Session, reference: number): Promise<string[]> {
  const answer = (await asked(session, 'variables', { reference })) as {
    variables?: Array<{ name: string; value: string; type?: string; variablesReference?: number }>;
  };
  const all = answer.variables ?? [];
  return [
    ...all
      .slice(0, MOST_VARIABLES)
      .map(
        variable =>
          `- ${variable.name}${variable.type ? ` (${variable.type})` : ''} = ${short(variable.value)}${variable.variablesReference ? ` [reference ${variable.variablesReference}]` : ''}`,
      ),
    ...(all.length > MOST_VARIABLES ? [`... and ${all.length - MOST_VARIABLES} more.`] : []),
  ];
}
