/* What can be placed in what (etalii.adp spec 110, FR-013 to FR-019): among the system tools the system's rules say it
   (src/tools/system.ts), and otherwise what a level accepts, which starts as what its kind takes and is changed by a
   person per level. No tool names another as what it may be placed in. The program asks this before an element is
   added to a level or moved into one. */
import { KINDS as ADP } from './adp/tools-kinds';
import { KINDS as ADMIN } from './admin/tools-kinds';
import { toolOf, type ToolKind } from './kind';
import { systemPlacement, type Holding } from './system';

/* what each kind says it holds beside what it accepts, by its type without a version */
const HOLDING = new Map<string, Holding>([
  ...(ADP as readonly ToolKind[]).map((kind): [string, Holding] => [`adp/${kind.called}`, kind]),
  ...(ADMIN as readonly ToolKind[]).map((kind): [string, Holding] => [`adp/${kind.called}`, kind]),
]);

/* whether an element of one kind can be placed in an element of another, by the types of their kinds with or without a
   version, where the level it goes in accepts the tools it does (their types without a version); where nothing is
   said of what it accepts, only the system's rules hold */
export function placedIn(parent: string, child: string, accepted?: readonly string[]): boolean {
  const decided = systemPlacement(parent, child, HOLDING.get(toolOf(parent)));
  if (decided !== undefined) return decided;
  return !accepted || accepted.map(toolOf).includes(toolOf(child));
}
