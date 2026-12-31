/* A cascading dependency graph: elements, each a rounded box with its name and the large circle of its state, placed
   freely, and the dependencies between them, which may run in a circle. A dependency from one element to another says
   that the second depends on the first: the first is one of the second's inputs, and what goes wrong with it cascades
   to the second along the arrow, whose head is at the second.

   What each element says of itself is what its state is worked out from (format/cascade.ts): its knockout threshold,
   its warning threshold, where it has one, and whether it is critical. Its state itself is never kept: it is worked
   out from the graph whenever the graph is another. Elements and dependencies are known by their ids, which every one
   has from where it is made, so that a dependency names its two elements by them and the changes of several people
   are told apart while the graph is shared (spec 102).

   A dependency is drawn along one of the routes of the shapes library, which draws them:
   straight where it says none, or a curve, angled at right angles, or rounded at right angles with round corners. */
import type { ROUTES } from './disk/values';
import type { Noted } from '../../../../core/platform/notes/notes';

/* the way a dependency's line is drawn */
export type CascadingRoute = (typeof ROUTES)[number];

export interface CascadingElement {
  id: string;
  name: string;
  /* the top left corner of its box, anywhere on the plane */
  x: number;
  y: number;
  /* the share of its inputs, in percent, that must stay healthy (not red): at or below it, with one input red, it is
     red itself; 0 to 100, lower holding out longer; a file that says none
     is read as 25 */
  knockout: number;
  /* the share of its inputs, in percent, that are healthy at or below which it is yellow: 0 to 100, above the knockout
     threshold; no warning where it says none */
  warning?: number;
  /* true where it is red whatever its inputs are */
  critical?: boolean;
}
export interface CascadingDependency {
  id: string;
  /* the element that is the input, and the element that depends on it, by their ids */
  from: string;
  to: string;
  /* the route of its line; straight where it says none */
  route?: CascadingRoute;
}
export interface CascadingDocument extends Noted {
  elements: CascadingElement[];
  dependencies: CascadingDependency[];
}

/* the state an element is in, as the color of its circle */
export type CascadingState = 'green' | 'yellow' | 'red';
