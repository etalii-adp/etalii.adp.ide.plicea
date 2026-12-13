/* What the tools found wrong with the documents they show (the report of ToolHost.problems), beside what the storage found wrong
   with the project's files: the Problems tool window, the status bar, the Explorer and the Properties list them alike,
   as the page asks the part (PageProblems). What a tool reported is its own until it reports again, or stops showing
   the document. */
import type { Item, PartOwn, ShownProblem, ToolProblem } from '../../../../core/client/common/tool/kit';
import { page } from './reach';

/* what this module keeps for itself, made once the page started the part */
let kept: PartOwn | undefined;
const mine = (): PartOwn | undefined => (kept ??= page()?.own());
/* by the id of the item, with what it said, so that saying the same again draws nothing again */
const byItem = new Map<string, { said: string; problems: readonly ShownProblem[] }>();

export function report(item: Item, found: readonly ToolProblem[]): void {
  const said = JSON.stringify(found.map(one => [one.severity, one.message]));
  const was = byItem.get(item.id);
  const problems = found.map((one): ShownProblem => ({
    severity: one.severity,
    message: one.message,
    item,
    paths: [],
    disables: false,
    ...(one.select ? { select: one.select } : {}),
  }));
  if (problems.length) byItem.set(item.id, { said, problems });
  else byItem.delete(item.id);
  /* the same problems again keep what picking them selects up to date, and draw nothing again */
  if ((was?.said ?? '[]') !== said) mine()?.changed();
}

/** Every problem there is now: what is wrong with the project's files, then what the tools found. */
export function problemsNow(): readonly ShownProblem[] {
  const reach = page();
  if (!reach) return [];
  mine()?.read();
  const reported = [...byItem.values()].flatMap(one => one.problems);
  const stored = reach.project().status.problems;
  if (!reported.length) return stored;
  /* what the service's check of a file found and the tool that shows it reports too is listed once, as the tool
     reports it: picking it there selects what it is about */
  const told = new Set(reported.map(one => `${one.item.id}\n${one.message}`));
  return [
    ...stored.filter(one => one.severity !== 'warning' || !told.has(`${one.item.id}\n${one.message}`)),
    ...reported,
  ];
}
