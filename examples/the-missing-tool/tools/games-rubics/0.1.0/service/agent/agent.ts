/* What Rubics Cube solver offers the agent: the cube and the way to solve it in words, and the functions that turn it as a
   person does on the page. What it changes, everybody sees turning. */
import { leading, nth } from '../../../../../../core/platform/present';
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import { agentFunction, copyOf, numberArg, textArg, withMeta } from '../../../../../../core/platform/service/agent-kit';
import { form } from '../../disk/disk';
import type { ToolDocument } from '../../document';
import { cubeOf, FACE_NAMES, netOf } from '../../model/cube';
import { copyFrom, courseOf, cubeNow, goTo, reset, scrambleWith, solvedNow, turnBy } from '../../model/edits';
import { findingsOf } from '../../model/findings';
import { PHASES, STAGES, stepAt } from '../../model/solution';
import { type Step, turnsIn } from '../../model/solver/walk';
import { scrambleOf, strangersOf, turnsOf, written } from '../../model/turns';

const ABOUT =
  'Shows a cube in 3D, mixes it and solves it, and explains every step with the algorithms that people learn, in three phases.';
const TURNS = {
  type: 'string',
  description: "Turns with a space between them, as \"R U R' U'\": U, D, R, L, F and B for a face, M, E and S for a middle layer, x, y and z for the whole cube; ' for backwards and 2 for half a turn.",
} as const;
const NET = 'its nine stickers from top left to bottom right, each by the face its color is on when solved: U white, R red, F green, D yellow, L orange, B blue';

const turnsGiven = (text: string): string[] => {
  const strange = strangersOf(text);
  if (strange.length) {
    throw new Error(`"${strange[0]}" is no turn of a cube.`);
  }
  return turnsOf(text);
};
const stepSaid = (step: Step, index: number): string =>
  `${index + 1}. ${step.title} (${PHASES.find(one => one.phase === nth(STAGES, step.stage).phase)?.name}, ${nth(STAGES, step.stage).name}): ${written(turnsIn(step))}`;

export function describe(doc: ToolDocument): string {
  const { solution, made, scramble, turns } = courseOf(doc);
  const wrong = findingsOf(doc).map(one => 'Wrong: ' + one);
  const net = Object.entries(netOf(cubeNow(doc))).map(([face, letters]) => `${face}: ${letters}`);
  const at = stepAt(solution, made);
  return [
    solvedNow(doc) ? 'The cube is solved.' : 'The cube is not solved.',
    `Scrambled by: ${written(scramble) || 'nothing'}. Turned by hand after that: ${written(turns) || 'nothing'}.`,
    'Its faces now, U white, R red, F green, D yellow, L orange, B blue:',
    ...net,
    ...(solution.steps.length
      ? [
          `The solution has ${solution.steps.length} steps and ${solution.turns.length} turns, of which ${made} are made; it is at step ${at + 1}.`,
          ...solution.steps.map(stepSaid),
        ]
      : []),
    ...wrong,
  ].join('\n');
}

const functions: ReadonlyArray<AgentFunction<ToolDocument>> = [
  agentFunction(
    'scramble',
    'Takes a solved cube and mixes it: with the turns that are given, or with twenty at random.',
    { turns: TURNS },
    [],
    (before, args) => {
      const document = copyOf(before);
      const given = turnsGiven(textArg(args, 'turns', true));
      const turns = given.length ? given : scrambleOf();
      scrambleWith(document, turns);
      const { solution } = courseOf(document);
      return {
        document,
        said: `Scrambled it with ${written(turns)}. The solution has ${solution.steps.length} steps and ${solution.turns.length} turns.`,
        label: 'Scramble',
      };
    },
  ),
  agentFunction('turn', 'Turns the cube as a person does by hand.', { turns: TURNS }, ['turns'], (before, args) => {
    const document = copyOf(before);
    const turns = turnsGiven(textArg(args, 'turns'));
    turnBy(document, turns);
    return { document, said: `Turned it: ${written(turns)}.${solvedNow(document) ? ' It is solved.' : ''}`, label: 'Turn the Cube' };
  }),
  agentFunction(
    'solve',
    'Goes on with the solution up to the end of a step or a phase, or back to one that is done; the whole solution where neither is given.',
    {
      step: { type: 'integer', minimum: 0, description: 'The step to go to the end of, counted from 1; 0 goes back to the beginning.' },
      phase: { type: 'string', enum: PHASES.map(one => one.phase), description: 'The phase to go to the end of.' },
    },
    [],
    (before, args) => {
      const document = copyOf(before);
      const { solution } = courseOf(document);
      /* the steps of a phase and of those before it */
      const upTo = (phase: string): number => {
        const last = PHASES.findIndex(one => one.phase === phase);
        const phases = PHASES.slice(0, last + 1).map(one => one.phase);
        return solution.steps.filter(one => phases.includes(nth(STAGES, one.stage).phase)).length;
      };
      const step = args.phase === undefined ? (numberArg(args, 'step') ?? solution.steps.length) : upTo(textArg(args, 'phase'));
      if (step > solution.steps.length) {
        throw new Error(`The solution has ${solution.steps.length} steps.`);
      }
      goTo(document, solution.begins[step] ?? solution.turns.length);
      return {
        document,
        said: solvedNow(document) ? 'Solved it.' : `It is at the end of step ${step} of ${solution.steps.length}.`,
        label: 'Solve',
      };
    },
  ),
  agentFunction(
    'explain_step',
    'Says what is seen at a step of the solution, which turns are made and why they work. It changes nothing.',
    { step: { type: 'integer', minimum: 1, description: 'The step, counted from 1; the one the cube is at where it is left out.' } },
    [],
    (before, args) => {
      const { solution, made } = courseOf(before);
      const index = (numberArg(args, 'step') ?? stepAt(solution, made) + 1) - 1;
      const step = solution.steps[index];
      if (!step) {
        throw new Error(solution.steps.length ? `The solution has ${solution.steps.length} steps.` : 'The cube is solved: there are no steps.');
      }
      const parts = step.parts.map(part => `${part.name ?? { hold: 'Hold', set: 'Set up', does: 'Turn' }[part.what]}: ${written(part.turns)}`);
      return { said: [stepSaid(step, index), `You see: ${step.seen}`, ...parts, `Why it works: ${step.why}`].join('\n') };
    },
  ),
  agentFunction(
    'copy_cube',
    'Starts with a cube as it is, as one a person holds in their hands, by the stickers of its six faces.',
    Object.fromEntries(FACE_NAMES.map(name => [name, { type: 'string', description: `The ${name} face: ${NET}.` }])),
    [...FACE_NAMES],
    (before, args) => {
      const document = copyOf(before);
      const [up, right, front, down, left, back] = leading(FACE_NAMES.map(name => textArg(args, name)), 6);
      const cube = cubeOf({ up, right, front, down, left, back });
      if (!cube) {
        throw new Error('Each face has nine letters, each one of U, R, F, D, L and B.');
      }
      copyFrom(document, cube);
      return { document, said: ['Copied the cube.', ...findingsOf(document)].join(' '), label: 'Copy a Real Cube' };
    },
  ),
  agentFunction('reset', 'Takes a solved cube, and forgets every turn.', {}, [], before => {
    const document = copyOf(before);
    reset(document);
    return { document, said: 'It is a solved cube again.', label: 'Take a Solved Cube' };
  }),
];

export const agent: AgentForm<ToolDocument> = {
  name: 'gamesrubics',
  about: ABOUT,
  read: source => form.text.read(source) as ToolDocument,
  write: (doc, was) => form.text.write(doc, was),
  describe,
  functions: withMeta(functions, {
    scramble: { title: 'Scramble the cube', effect: { does: 'changes' }, examples: [{}, { turns: "R U2 F' L D" }] },
    turn: { title: 'Turn the cube', effect: { does: 'changes' }, examples: [{ turns: "R U R' U'" }] },
    solve: { title: 'Solve the cube, or a part of it', effect: { does: 'changes' }, examples: [{ phase: 'first' }, { step: 3 }] },
    explain_step: { title: 'Explain a step', effect: { does: 'reads' }, examples: [{ step: 1 }] },
    copy_cube: {
      title: 'Copy a real cube',
      effect: { does: 'changes' },
      examples: [
        { up: 'UUU UUU UUU', right: 'RRR RRR RRR', front: 'FFF FFF FFF', down: 'DDD DDD DDD', left: 'LLL LLL LLL', back: 'BBB BBB BBB' },
      ],
    },
    reset: { title: 'Take a solved cube', effect: { does: 'changes' }, examples: [{}] },
  }),
};
