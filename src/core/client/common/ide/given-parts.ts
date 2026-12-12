/* The parts the tools add to the page (portal.ts, parts; etalii.adp spec 113), as the shell's modules ask for them:
   page-parts.ts starts them. Where no part holds git's window, the page offers nothing of git. */
import type { PageGit, PagePart, PageProblems } from '../tool/contract';
import { portal } from './portal';

/* the parts this page was given */
export const pageParts = (): readonly PagePart[] => portal.parts ?? [];
/* the part that holds git's window, where there is one */
export const gitPart = (): PageGit | undefined => pageParts().find(one => one.git)?.git;
/* the part that holds the Problems (ide-problems, a system tool every page is given); a page given none lists nothing
   and takes no report */
const noProblems: PageProblems = { report: () => undefined, now: () => [] };
export const problemsPart = (): PageProblems => pageParts().find(one => one.problems)?.problems ?? noProblems;
