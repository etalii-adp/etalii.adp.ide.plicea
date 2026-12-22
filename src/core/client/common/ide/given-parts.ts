/* The parts the tools add to the page (portal.ts, parts; etalii.adp spec 113), as the shell's modules ask for them:
   page-parts.ts starts them. Where no part holds git's window, the page offers nothing of git. */
import type {
  PageCommit,
  PageDebug,
  PageGit,
  PageLinks,
  PagePart,
  PageProblems,
  PageToolbox,
  HostDebug,
} from '../tool/contract';
import { pagePortal } from './portal';

/* the parts this page was given, but one that uses what no part serves, as the Git and Commit tool windows without git
   storage */
export const pageParts = (): readonly PagePart[] => {
  const given = pagePortal().parts ?? [];
  return given.filter(one => !one.uses || given.some(other => other.serves === one.uses));
};
/* the parts that hold git's window and the Commit tool window, where there are */
export const gitPart = (): (PageGit & PageCommit) | undefined => {
  const git = pageParts().find(one => one.git)?.git;
  const commit = pageParts().find(one => one.commit)?.commit;
  return git && commit ? { ...git, ...commit } : undefined;
};
/* the part that holds the Problems (ide-problems, a system tool every page is given); a page given none lists nothing
   and takes no report */
const noProblems: PageProblems = { report: () => undefined, now: () => [], failed: () => false };
export const problemsPart = (): PageProblems => pageParts().find(one => one.problems)?.problems ?? noProblems;
/* the part that holds the Toolbox (ide-toolbox, a system tool every page with a Toolbox is given) */
export const toolboxPart = (): PageToolbox => {
  const found = pageParts().find(one => one.toolbox)?.toolbox;
  if (!found) {
    throw new Error('This page was given no Toolbox');
  }
  return found;
};
/* the part that links items of several documents (ide-links, a system tool), where the page was given it */
export const linksPart = (): PageLinks | undefined => pageParts().find(one => one.links)?.links;
/* the part that debugs (ide-debug, a system tool), where the page was given it: the breakpoints beside the lines of
   the code editor, and what a tool hands it of its debugger */
export const debugPart = (): (PageDebug & { readonly host: HostDebug }) | undefined =>
  pageParts().find(one => one.debug)?.debug;
