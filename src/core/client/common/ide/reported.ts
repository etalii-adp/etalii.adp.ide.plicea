/* What the tools found wrong with the documents they show (host.problems.report), beside what the storage found wrong with
   the project's files: the Problems tool window, the status bar, the Explorer and the Properties list them alike. What a
   tool reported is its own until it reports again, or stops showing the document. */
import { own } from './state';
import { project } from './storage';
import type { Item, Problem, ToolProblem } from './types';

/** A problem as the page lists it; one a tool reported selects what it is about when it is picked. */
export interface ShownProblem extends Problem {
  readonly select?: () => void;
}

const mine = own();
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
  if ((was?.said ?? '[]') !== said) mine.changed();
}

/** Every problem there is now: what is wrong with the project's files, then what the tools found. */
export function problemsNow(): readonly ShownProblem[] {
  mine.read();
  const reported = [...byItem.values()].flatMap(one => one.problems);
  return reported.length ? [...project.status.problems, ...reported] : project.status.problems;
}
