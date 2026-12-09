/* The parts the tools add to the page (portal.ts, parts; etalii.adp spec 113), as the shell's modules ask for them:
   page-parts.ts starts them. Where no part holds git's window, the page offers nothing of git. */
import type { PageGit, PagePart } from '../tool/contract';
import { portal } from './portal';

/* the parts this page was given */
export const pageParts = (): readonly PagePart[] => portal.parts ?? [];
/* the part that holds git's window, where there is one */
export const gitPart = (): PageGit | undefined => pageParts().find(one => one.git)?.git;
