/* What each part of the drawing of a target audience personas diagram is handed, and what it is lit by. */
import type { PersonasDrawn } from './drawn';
import type { PersonasGestures } from './handling/gestures';
import type { PersonasShown } from './opened';
import type { PersonasState } from './use-personas';

export interface Drawing {
  readonly shown: PersonasShown;
  readonly state: PersonasState;
  readonly drawn: PersonasDrawn;
  readonly gestures: PersonasGestures;
}
/** Whether the filter does not keep an element, which is then faded; what is selected never is. */
export const isFaded = ({ state, drawn: { kept } }: Drawing, element: string): boolean =>
  !!kept && !kept.elements.has(element) && !state.selecting.on(element);
/** Whether an opinion is selected, or the persona or the topic it joins. */
export function isLit({ state, drawn: { doc } }: Drawing, at: number): boolean {
  const opinion = doc.opinions[at];
  return (
    state.selecting.on(`o.${at}`) ||
    doc.personas.some((one, p) => one.id === opinion?.persona && state.selecting.on(`p.${p}`)) ||
    doc.topics.some((one, t) => one.id === opinion?.topic && state.selecting.on(`t.${t}`))
  );
}
