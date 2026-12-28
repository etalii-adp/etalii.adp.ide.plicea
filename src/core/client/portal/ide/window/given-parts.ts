/* The parts the tools add to the page (portal.ts, parts; etalii.adp spec 113), as the shell's modules ask for them:
   page-parts.ts starts them. Where no part holds git's window, the page offers nothing of git. */
import type { PageCommit, PageLanguage, PageGit, PagePart, PageProblems } from '../../../contract/page-parts';
import type { PageDebug, PageLinks, HostDebug } from '../../../contract/host-shell';
import type { PageToolbox } from '../../../contract/page-reach';
import { toolSwitchedOff } from '../../../../loader/client/shown';
import { pagePortal } from './portal';
import type { KindInfo } from '../types';

/* whether the tool of a part is on: a tool without a kind is switched off by its folder */
const isOn = ({ tool }: PagePart): boolean => !tool || !toolSwitchedOff(tool);
/* the kinds whose tools are on, as the shell hands them once the storage said which there are (kinds.ts, kindsOn); none
   before that */
let kindsOn: () => readonly KindInfo[] = () => [];
export const kindsAre = (given: () => readonly KindInfo[]): void => void (kindsOn = given);
/* the parts this page was given, whether the tools they are for are on or off now, but one that uses what no part serves:
   those the page starts, so that one whose tools are switched on later is ready the moment it shows */
export const givenParts = (): readonly PagePart[] => {
  const given = pagePortal().parts ?? [];
  return given.filter(one => !one.uses || given.some(other => other.serves === one.uses));
};
/* The parts this page was given that have something to show now (Peter, 2026-12-23): not one that uses what no part of a
   tool that is on serves, as the Git and Commit tool windows without git storage, nor one that is for the tools of
   kinds of which none is on, as the Debug tool window without a tool that debugs. Tools come and go while the page is
   open, so it is asked anew each time; the shell follows it (shell.ts, followParts). */
const shows = (one: PagePart, given: readonly PagePart[]): boolean =>
  (!one.uses || given.some(other => other.serves === one.uses && isOn(other))) &&
  (!one.forKinds || kindsOn().some(one.forKinds));
export const pageParts = (): readonly PagePart[] => {
  const given = givenParts();
  return given.filter(one => shows(one, given));
};
/* The first of those that has what is looked for. The page asks this for every item it draws, as whether it is shared, so
   only a part that has it is looked at, and the kinds, of which there are many, are gone through for the Debug alone. */
export const partWith = (has: (one: PagePart) => unknown): PagePart | undefined => {
  const given = givenParts();
  return given.find(one => has(one) && shows(one, given));
};
/* the parts that hold git's window and the Commit tool window, where there are */
export const gitPart = (): (PageGit & PageCommit) | undefined => {
  const git = partWith(one => one.git)?.git;
  const commit = partWith(one => one.commit)?.commit;
  return git && commit ? { ...git, ...commit } : undefined;
};
/* the part that holds the Problems (ide-problems, a system tool every page is given); a page given none lists nothing
   and takes no report */
const noProblems: PageProblems = {
  report: () => undefined,
  now: () => [],
  checked: () => undefined,
  show: () => false,
  failed: () => false,
};
export const problemsPart = (): PageProblems => partWith(one => one.problems)?.problems ?? noProblems;
/* the part that holds the Toolbox (ide-toolbox, a system tool every page with a Toolbox is given) */
export const toolboxPart = (): PageToolbox => {
  const found = partWith(one => one.toolbox)?.toolbox;
  if (!found) {
    throw new Error('This page was given no Toolbox');
  }
  return found;
};
/* the part that links items of several documents (ide-links, a system tool), where the page was given it */
export const linksPart = (): PageLinks | undefined => partWith(one => one.links)?.links;
/* the part that debugs (ide-debug, a system tool), where the page was given it: the breakpoints beside the lines of
   the code editor, and what a tool hands it of its debugger */
export const debugPart = (): (PageDebug & { readonly host: HostDebug }) | undefined =>
  partWith(one => one.debug)?.debug;
/* the part for languages (ide-language, a system tool), where the page was given it: what a language service finds in
   the file the code editor shows, and how it is */
export const languagePart = (): PageLanguage | undefined => partWith(one => one.language)?.language;
