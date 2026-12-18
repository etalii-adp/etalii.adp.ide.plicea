/* What the template graph.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import { relationWays } from '../../../../core/client/common/tool/kit';
import type { EdgeKind } from './layout';

/* the ways to work on the Diagram: select, or draw the arrows between its nodes */
export const WAYS = relationWays(
  'Click a class, an individual or an arrow to select it, Shift-click to add to the selection, and drag over the empty diagram to select with a frame',
  'Drag from a class to the class it is a kind of, between a class and an individual to make it one of the class, or from an individual to another to say what it has',
);

/* the click that follows letting go of an arrow is no click on the diagram, which would select nothing */
export function swallowClick(): void {
  const swallow = (event: Event): void => {
    event.stopPropagation();
    event.preventDefault();
  };
  addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => removeEventListener('click', swallow, true), 0);
}

/* whether the Diagram shows the individuals too, as it was last chosen in this browser */
export const PEOPLE = 'owl-graph-individuals';

/* and the arrows of the object properties */
export const HAS = 'owl-graph-properties';

export const HEAD: Readonly<Record<EdgeKind, string>> = {
  sub: 'owl-is',
  type: 'owl-is',
  assertion: 'owl-has',
  property: 'owl-has',
};

export const SAYS: Readonly<Record<EdgeKind, string>> = {
  sub: 'Is a subclass of',
  type: 'Is an individual of',
  assertion: 'Has, by an object property',
  property: 'Object property, from its domain to its range',
};
