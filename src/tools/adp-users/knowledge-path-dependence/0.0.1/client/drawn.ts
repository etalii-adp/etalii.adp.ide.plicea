/* What is drawn of a path dependency graph at a moment: where everything is, in the diagram or in its Visualization, and
   what its values come to. */
import type { DeepReadonly } from '../../../../../core/client/portal/tool/kit';
import type { PathDocument } from '../document';
import { type Worked, worked } from '../format/route';
import { type Flow, flowOf } from './flow/layout';
import { type Laid, laidOut } from './layout';

/** What is drawn of a graph at this moment. */
export interface PathDrawn {
  readonly doc: DeepReadonly<PathDocument>;
  readonly laid: Laid;
  /* the same, where it is drawn as the Visualization */
  readonly flow: Flow | null;
  readonly result: Worked;
}
/** Works out what is drawn of a graph as it is at this moment. */
export function drawnOf(doc: DeepReadonly<PathDocument>, flowing: boolean): PathDrawn {
  const result = worked(doc);
  const flow = flowing ? flowOf(doc, result) : null;
  return { doc, laid: flow ?? laidOut(doc), flow, result };
}
