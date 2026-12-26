/* What wizard.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */

/* one line of the hierarchy a project would start with */

export interface Level {
  name: string;
  kind: string;
  icon: string;
  colour: string;
  /* the recipes that put it there */
  from: string[];
  children: Level[];
}

/* an icon and the colour it is drawn in */
export interface Drawn {
  icon: string;
  colour: string;
}

/* what Steps shows and what its events do, worked out before it is drawn */
export function useSteps({
  labels,
  step,
  reached,
  sized,
  skipped,
  go,
}: {
  labels: readonly string[];
  step: number;
  reached: number;
  sized: boolean;
  /* the steps that ask nothing of what is being made: those between the first and the name for a copy of an example,
     and those on technology and delivery for a project that is no software */
  skipped: readonly number[];
  go: (step: number) => void;
}): {
  asksNothing: (i: number) => boolean;
  labels: readonly string[];
  step: number;
  reached: number;
  sized: boolean;
  go: (step: number) => void;
} {
  const asksNothing = (i: number): boolean => skipped.includes(i);
  return { asksNothing, labels, step, reached, sized, go };
}
