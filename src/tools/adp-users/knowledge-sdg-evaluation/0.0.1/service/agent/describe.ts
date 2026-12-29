/* An SDG evaluation in words for the agent, and the arguments its functions take, each checked before anything changes:
   a passage by its id or its name, a target by its number. */
import type { AgentContext, AgentFiles } from '../../../../../../core/platform/service/agent';
import { namedIn, numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { nth } from '../../../../../../core/platform/present';
import type { Direction, SdgDocument, SdgPassage, Substance } from '../../document';
import { DIRECTIONS, SUBSTANCES } from '../../disk/values';
import { GOALS, type Target, targetOf, targetSaid } from '../../format/goals';
import { readSource } from '../../format/reading/read';
import type { Source } from '../../format/reading/source';
import {
  DIRECTION_NAMES,
  STATE_NAMES,
  STATES,
  SUBSTANCE_NAMES,
  type Verdict,
  type Weighed,
  signed,
  statesOf,
  tally,
  weighed,
} from '../../format/weighing';

export type Doc = SdgDocument;
export type Args = Readonly<Record<string, unknown>>;

/* the most passages the description lists; the rest are found with list_passages */
const MOST_LISTED = 200;

/** Reads the document of an evaluation before a function runs. */
export async function readFor(path: string, files: AgentFiles): Promise<Source> {
  if (!path) {
    throw new Error('The evaluation is about no document yet: set one with set_document.');
  }
  try {
    return await readSource(path, await files.bytes(path));
  } catch (error) {
    throw new Error(`"${path}" cannot be read: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error,
    });
  }
}
export const sourceOf = (context: AgentContext | undefined): Source => context?.prepared as Source;

export const slashed = (path: string): string => path.replace(/\\/g, '/');
/** The passage an argument names, by its id or by what it is called; says which there are where it names none. */
export function passageArg(doc: Doc, args: Args, name = 'passage'): SdgPassage {
  const named = textArg(args, name);
  return nth(
    doc.passages,
    namedIn(
      doc.passages,
      named,
      'passage',
      one => one.id,
      one => one.name,
    ),
  );
}
/** The target an argument names, as the 2030 Agenda numbers it; refuses a number that is none of the 169. */
export function knownTarget(number: string): Target {
  const target = targetOf(number);
  if (!target) {
    throw new Error(`the 2030 Agenda has no target ${number}; a number is as 7.2 or 7.a, and find_targets lists them`);
  }
  return target;
}
export const targetArg = (args: Args, name = 'target'): Target => knownTarget(textArg(args, name));
/** The goal an argument names, from 1 to 17, or none. */
export function goalArg(args: Args): number | undefined {
  const goal = numberArg(args, 'goal', true);
  if (goal !== undefined && !GOALS[goal - 1]) {
    throw new Error('goal is a number from 1 to 17.');
  }
  return goal;
}
export const directionArg = (args: Args): Direction | undefined => DIRECTIONS.find(one => one === args.direction);
export const substanceArg = (args: Args): Substance | undefined => SUBSTANCES.find(one => one === args.substance);
/* a text that is left as it is where it was not given, and taken away where it is empty */
export const clearedArg = (args: Args, name: string): string | undefined =>
  args[name] === undefined || args[name] === null ? undefined : textArg(args, name, true);

/** What a verdict says, as a line of a list. */
export function verdictSaid(verdict: Verdict): string {
  const how = verdict.substance ? `, ${SUBSTANCE_NAMES[verdict.substance].toLowerCase()}` : '';
  const state = verdict.proposed ? ', proposed' : '';
  return `${DIRECTION_NAMES[verdict.direction].toLowerCase()} ${targetSaid(verdict.target)}${how} (id ${verdict.id}, by ${verdict.by ?? 'somebody'}${state})`;
}
/** A passage as a line of a list, with what it does. */
export function passageSaid(passage: SdgPassage, { byPassage }: Weighed): string {
  const verdicts = byPassage.get(passage.id) ?? [];
  const on = passage.page === undefined ? '' : `, page ${passage.page}`;
  return [
    `- "${passage.name}" (id ${passage.id}${on}): ${JSON.stringify(passage.quote)}`,
    ...(verdicts.length ? verdicts.map(one => `  - ${verdictSaid(one)}`) : ['  - no verdict yet']),
  ].join('\n');
}

/** What the agent is told of an evaluation. */
export function describe(doc: Doc): string {
  if (!doc.document) {
    return 'It is about no document yet: set one with set_document.';
  }
  const at = weighed(doc);
  const counted = tally(at);
  const open = GOALS.flatMap(goal => {
    const left = goal.targets.filter(one => statesOf(one.number, at)[0] === 'open').length;
    return left ? [`goal ${goal.number}: ${left}`] : [];
  });
  const more = doc.passages.length - MOST_LISTED;
  return [
    `It evaluates "${doc.document}". Read that with read_document, look for words in it with find_in_document, and look targets up with find_targets.`,
    '',
    `Of the 169 targets: ${STATES.map(state => `${counted[state]} ${STATE_NAMES[state].toLowerCase()}`).join(', ')}.`,
    ...(open.length ? [`Not weighed yet, by goal: ${open.join(', ')}.`] : []),
    '',
    `Passages (${doc.passages.length}), each with what it says and its verdicts:`,
    ...(doc.passages.length ? doc.passages.slice(0, MOST_LISTED).map(one => passageSaid(one, at)) : ['- none yet']),
    ...(more > 0 ? [`- and ${more} more, which list_passages answers`] : []),
    '',
    `Tensions between targets (${doc.tensions.length}):`,
    ...(doc.tensions.length
      ? doc.tensions.map(
          one =>
            `- ${targetSaid(one.a)} and ${targetSaid(one.b)}: ${signed(one.score)}${one.reason ? `, ${one.reason}` : ''} (id ${one.id}, by ${one.by ?? 'somebody'}${one.proposed ? ', proposed' : ''})`,
        )
      : ['- none yet']),
  ].join('\n');
}
