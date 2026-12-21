/* What can be placed in what (etalii.adp spec 110, FR-013 to FR-019): among the system tools the system's rules say it
   (src/core/loader/system.ts), and otherwise what a level accepts, which starts as what its kind takes and is changed by a
   person per level. No tool names another as what it may be placed in. The program asks this before an element is
   added to a level or moved into one. */
import { allTools } from './set';
import { toolOf } from '../platform/kind';
import { systemPlacement, type Holding } from './system';

/* what each kind says it holds beside what it accepts, by its type without a version */
const HOLDING = (): ReadonlyMap<string, Holding> =>
  new Map(allTools().flatMap(set => set.kinds.map((kind): [string, Holding] => [`adp/${kind.called}`, kind])));

/* whether an element of one kind can be placed in an element of another, by the types of their kinds with or without a
   version, where the level it goes in accepts the tools it does (their types without a version); where nothing is
   said of what it accepts, only the system's rules hold */
export function placedIn(parent: string, child: string, accepted?: readonly string[]): boolean {
  const decided = systemPlacement(parent, child, HOLDING().get(toolOf(parent)));
  if (decided !== undefined) {
    return decided;
  }
  return !accepted || accepted.map(toolOf).includes(toolOf(child));
}
