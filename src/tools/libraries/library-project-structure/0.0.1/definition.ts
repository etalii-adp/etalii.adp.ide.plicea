/* What a figure of the canvas is (figures.ts, and patterns.ts for the design patterns): a shape as the shapes library describes one,
   with what the canvas has to know of it beside. */
import type { Anchor, Primitive } from '../../../libraries/library-shapes/0.0.1/public';

/* an anchor, and what an arrow at it means, where the figure says more of it than its side */
export interface FigureAnchor extends Anchor {
  readonly means?: string;
}
export interface Figure extends Omit<Primitive, 'group' | 'anchors'> {
  readonly group: 'uml' | 'flowchart' | 'pattern';
  /* where it stands in its group, as Behavioral among the patterns, which the Toolbox finds it by too */
  readonly family: string;
  readonly anchors: readonly FigureAnchor[];
  /* what it is for, in one sentence */
  readonly about?: string;
  /* a box with a name over what it holds, with the word UML writes over the name of its sort */
  readonly holds?: { readonly said?: string };
  /* what a new one says, where that is not its name: nothing for one that is too small to say it */
  readonly says?: string;
}
