/* What the tools add to the page itself (etalii.adp spec 113, contracts/page-part.md): the parts a page was given
   (given-parts.ts), started with what they reach of the page, so that a part imports nothing of the shell. */
import type { PageReach, PartState } from '../tool/contract';
import { pageParts } from './given-parts';
import { closeNotice, copy, dialog, menu, menuAt, notice, popupAt, toast } from '../popups';
import { MenuLine } from '../popups.tsx';
import { personal } from '../../../storage';
import { commitsStay, visitsClone } from '../../../storage/connect';
import { body, show } from './docks';
import { iconColour, KINDS, WORD } from './kinds';
import { asText, byId, crumbsOf, fileUnder, fromLink, linkedRepos, linkOf, shownOnly, storedAsFiles } from './model';
import { openAsText, openDoc } from './open';
import { portal } from './portal';
import { own, state, update } from './state';
import { act, onAction, project, refused, storage } from './storage';
import { annotate } from './tools/code';
import { diffLocal, diffOfCommit, diffWithLocal } from './tools/diff';
import { askConflicts } from './tools/merge';
import { sharedPage } from './shared-page';

const reach: PageReach = {
  state: state satisfies PartState,
  update: (member, change) => update(member, change as never),
  own,
  storage: () => storage,
  project: () => project,
  act,
  onAction,
  refused,
  personal,
  commitsStay,
  visitsClone,
  model: {
    asText,
    byId,
    crumbsOf,
    fileUnder,
    linkedRepos,
    storedAsFiles,
    lockedBy: item => {
      const from = linkOf(item);
      return from?.link ? `Read-only, from ${fromLink(from)}` : shownOnly(item);
    },
  },
  open: openDoc,
  openAsText,
  windows: { body, show },
  kinds: { of: KINDS, colour: iconColour, word: tool => WORD[tool] },
  editors: { annotate, diffLocal, diffOfCommit, diffWithLocal, askConflicts },
  popups: { menu, menuAt, popupAt, dialog, notice, closeNotice, toast, copy, MenuLine },
  get gitMissing() {
    return portal.gitMissing;
  },
  sharedPage,
};

/* starts every part, once the page shows its project */
export function startParts(): void {
  for (const one of pageParts()) one.start?.(reach);
}
