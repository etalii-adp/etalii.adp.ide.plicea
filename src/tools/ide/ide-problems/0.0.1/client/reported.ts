/* What the tools found wrong with the documents they show (the report of ToolHost.problems), beside what the storage found wrong
   with the project's files: the Problems tool window, the status bar, the Explorer and the Properties list them alike,
   as the page asks the part (PageProblems). What a tool reported is its own until it reports again, or stops showing
   the document. */
import type {
  FailedStep,
  Item,
  ItemChecked,
  PartOwn,
  ShownProblem,
  ToolProblem,
} from '../../../../../core/client/common/tool/kit';
import { page } from './reach';

/* what this module keeps for itself, made once the page started the part */
let kept: PartOwn | undefined;
const mine = (): PartOwn | undefined => (kept ??= page()?.own());
/* by the id of the item and who says it, the item's own tool or one that was added to it, with what it said, so that saying the same again draws nothing again */
const byItem = new Map<string, { said: string; problems: readonly ShownProblem[] }>();

/* Reports the problems a tool found in an item, in place of those it found before. */
export function report(item: Item, found: readonly ToolProblem[], from = ''): void {
  const key = `${item.id}\n${from}`;
  const said = JSON.stringify(found.map(one => [one.severity, one.message]));
  const was = byItem.get(key);
  const problems = found.map((one): ShownProblem => ({
    severity: one.severity,
    message: one.message,
    item,
    paths: [],
    disables: false,
    ...(one.select ? { select: one.select } : {}),
  }));
  if (problems.length) {
    byItem.set(key, { said, problems });
  } else {
    byItem.delete(key);
  }
  /* the same problems again keep what picking them selects up to date, and draw nothing again */
  if ((was?.said ?? '[]') !== said) {
    mine()?.changed();
  }
}

/* what failed of what was done, the newest first; each stays until it is dismissed or taken again, and the same words
   again of the same item are listed once */
const failures: ShownProblem[] = [];
/* the most failures that are kept; older ones go */
const MOST_FAILURES = 20;

/* Shows that something failed in Problems, where the window offers it; false where it does not. */
export function failed(message: string, item?: Item, step?: FailedStep): boolean {
  const reach = page();
  if (!reach?.windows.offered('problems')) {
    return false;
  }
  const of = item ?? reach.model.root();
  const gone = (): void => {
    const at = failures.indexOf(problem);
    if (at >= 0) {
      failures.splice(at, 1);
    }
    mine()?.changed();
  };
  const problem: ShownProblem = {
    severity: 'error',
    message,
    item: of,
    paths: [],
    disables: false,
    step: step
      ? {
          label: step.label,
          run: () => {
            gone();
            step.run();
          },
        }
      : { label: 'Dismiss', run: gone },
  };
  const same = failures.findIndex(one => one.item.id === of.id && one.message === message);
  if (same >= 0) {
    failures.splice(same, 1);
  }
  failures.unshift(problem);
  failures.splice(MOST_FAILURES);
  /* the status bar's count of the errors draws the eye to it (titlebar.ts); the tool windows stay where they are */
  mine()?.changed();
  return true;
}

/** How far the service's check of an item's files is, where its tool checks them as a whole. */
export const checked = (item: Item): ItemChecked | undefined => page()?.project().status.checked(item);

/** Shows the tool window; false where the page does not offer it. */
export function show(): boolean {
  const reach = page();
  if (!reach?.windows.offered('problems')) {
    return false;
  }
  reach.windows.show('problems');
  return true;
}

/** Every problem there is now: what is wrong with the project's files, then what the tools found. */
export function problemsNow(): readonly ShownProblem[] {
  const reach = page();
  if (!reach) {
    return [];
  }
  mine()?.read();
  /* a failure of an item that is gone is of no use any more; the failures are listed first, the newest at the top */
  const failing = failures.filter(one => reach.model.alive(one.item));
  const reported = [...byItem.values()].flatMap(one => one.problems);
  const stored = reach.project().status.problems;
  if (!reported.length) {
    return failing.length ? [...failing, ...stored] : stored;
  }
  /* what the service's check of a file found and the tool that shows it reports too is listed once, as the tool
     reports it: picking it there selects what it is about */
  const told = new Set(reported.map(one => `${one.item.id}\n${one.message}`));
  return [
    ...failing,
    ...stored.filter(one => one.severity !== 'warning' || !told.has(`${one.item.id}\n${one.message}`)),
    ...reported,
  ];
}
