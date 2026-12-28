/* The steps of the solution as the panel beside the cube shows them: each in its stage, each stage in its phase, with how
   many of them are done, and the turns of a step with the one that is being made. */
import { nth } from '../../../../../core/platform/present';
import { useEffect, useRef, useState } from 'preact/hooks';
import { PHASES, STAGES } from '../model/solution';
import { type Part, type Phase, type Step, turnsIn } from '../model/solver/walk';
import type { Cubed } from './use-cube';

export type State = 'done' | 'now' | 'next';
export interface ShownTurn {
  readonly turn: string;
  readonly at: number;
  readonly state: State;
}
export interface ShownPart {
  readonly part: Part;
  readonly called: string;
  readonly turns: readonly ShownTurn[];
}
export interface ShownStep {
  readonly step: Step;
  readonly index: number;
  readonly begin: number;
  readonly end: number;
  readonly state: State;
}
export interface ShownStage {
  readonly index: number;
  readonly name: string;
  readonly goal: string;
  readonly steps: readonly ShownStep[];
}
export interface ShownPhase {
  readonly phase: Phase;
  readonly name: string;
  readonly stages: readonly ShownStage[];
  readonly done: number;
  readonly count: number;
  readonly state: State;
  /** Where in the solution it begins and ends, by its turns. */
  readonly begin: number;
  readonly end: number;
}
const stateOf = (begin: number, end: number, made: number, at: boolean): State =>
  made >= end ? 'done' : at || made > begin ? 'now' : 'next';

export function phasesOf({ course, made, at }: Pick<Cubed, 'course' | 'made' | 'at'>): ShownPhase[] {
  const { steps, begins, turns } = course.solution;
  const shown = steps.map((step, index): ShownStep => {
    const begin = nth(begins, index);
    const end = begin + turnsIn(step).length;
    return { step, index, begin, end, state: stateOf(begin, end, made, index === at) };
  });
  return PHASES.map(({ phase, name }) => {
    const stages = STAGES.map((stage, index) => ({
      ...stage,
      index,
      steps: shown.filter(one => one.step.stage === index),
    })).filter(one => one.phase === phase);
    const all = stages.flatMap(one => one.steps);
    const begin = all[0]?.begin ?? turns.length;
    const end = all.at(-1)?.end ?? begin;
    return {
      phase,
      name,
      stages,
      done: all.filter(one => one.state === 'done').length,
      count: all.length,
      state: all.some(one => one.state === 'now') ? 'now' : all.every(one => one.state === 'done') ? 'done' : 'next',
      begin,
      end,
    };
  });
}
const CALLED = { hold: 'Hold', set: 'Set up', does: 'Turn' } as const;
export function partsOf({ step, begin }: ShownStep, made: number, making: number | undefined): ShownPart[] {
  let at = begin;
  return step.parts.map(part => ({
    part,
    called: part.name ? `${part.name}${(part.times ?? 1) > 1 ? ` × ${part.times}` : ''}` : CALLED[part.what],
    turns: part.turns.map(turn => {
      const here = at++;
      return { turn, at: here, state: here === making ? 'now' : here < made ? 'done' : 'next' };
    }),
  }));
}

export interface Steps {
  readonly list: (element: HTMLDivElement | null) => void;
  readonly phases: readonly ShownPhase[];
  readonly folded: ReadonlySet<Phase>;
  /** The step that shows its explanation. */
  readonly opened: number;
  fold: (phase: Phase) => void;
  open: (step: number) => void;
}
export function useSteps(cube: Cubed): Steps {
  const [folded, setFolded] = useState<ReadonlySet<Phase>>(new Set());
  const [asked, setAsked] = useState<number | undefined>(undefined);
  const list = useRef<HTMLDivElement | null>(null);
  const phases = phasesOf(cube);
  const { at, busy } = cube;
  const row = cube.course.solution.turns;
  /* the list follows the cube, and a step a person opened to read stays open until the cube goes on */
  useEffect(() => {
    setAsked(undefined);
  }, [at, row]);
  const opened = asked ?? at;
  useEffect(() => {
    const now = list.current?.querySelector<HTMLElement>('[data-opened]');
    if (now && list.current) {
      const top = now.offsetTop - list.current.clientHeight * 0.28;
      list.current.scrollTo({ top, behavior: 'smooth' });
    }
  }, [at, row, busy]);
  return {
    list: element => {
      list.current = element;
    },
    phases,
    folded,
    opened,
    fold: phase => {
      const next = new Set(folded);
      if (!next.delete(phase)) {
        next.add(phase);
      }
      setFolded(next);
    },
    open: step => {
      setAsked(step === opened ? -1 : step);
    },
  };
}
