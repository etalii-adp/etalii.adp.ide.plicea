/* What the tools add to the page itself (etalii.adp spec 113, contracts/page-part.md): the parts a page was given
   (given-parts.ts), started with what they reach of the page, so that a part imports nothing of the shell. */
import type { PageReach, PartState } from '../../../contract/page-reach';
import { givenParts } from './given-parts';
import { closeNotice, closePopup, copy, dialog, menu, menuAt, notice, popupAt, toast } from '../../dialogs/popups';
import { MenuLine } from '../../dialogs/popups.tsx';
import { looks, personal } from '../../../../storage';
import { commitsStay, visitsClone } from '../../connect';
import { body, panelElements, show } from './docks';
import { iconColour, KINDS, WORD } from '../kinds';
import {
  alive,
  AS_CHECKED_OUT,
  byId,
  fromLink,
  linkedRepos,
  linkOf,
  modeOf,
  ownerOf,
  rootItem,
  refsOf,
  showAll,
  shownOnly,
  storedAsFiles,
} from '../model';
import { asText, crumbsOf, fileUnder } from '../model/shown-items';
import { inspected, openAsText, openDoc, pickedPart } from '../open';
import { actionsOf, sheetOf } from '../properties';
import { pagePortal } from './portal';
import { own, state, toolChanged, update } from '../state';
import { act, onAction, openedProject, projectIfOpen, refused, pageStorage } from '../storage';
import { annotate } from '../tools/code';
import { diffLocal, diffOfCommit, diffWithLocal } from '../tools/compare/diff';
import { askConflicts } from '../tools/compare/merge';
import { sharedPage } from '../documents/shared-page';
import { failed } from '../failed';
import { onSettingsChanged } from '../dialogs/layered/apply-layered';
import { PAGES } from '../dialogs/layered/setting';
import { openSettings } from '../dialogs/settings/open-settings';
import { present } from '../../../../platform/present';

const reach: PageReach = {
  state: state satisfies PartState,
  update: (member, change) => {
    update(member, change as never);
  },
  own,
  storage: () => pageStorage(),
  project: () => openedProject(),
  act,
  onAction,
  refused,
  failed,
  personal,
  looks,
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
    alive,
    ownerOf,
    root: () => rootItem(),
  },
  properties: {
    shown: () => {
      void state.redrawn.sheet;
      return { item: state.selected, picked: inspected(), kept: state.inspected };
    },
    sheetOf,
    on: actionsOf,
    modeOf,
    showAll,
    refsOf,
    asCheckedOut: AS_CHECKED_OUT,
    picked: pickedPart,
  },
  /* a guest of a collaboration sees a document in the one way it is shared, so no other is asked for */
  open: (item, mode) => {
    openDoc(item, pagePortal().guest ? undefined : mode);
  },
  redrawDocument: () => {
    toolChanged();
  },
  serving: () => pagePortal().views.servingTools?.() ?? [],
  servingElsewhere: () => {
    const notHere = new Set(
      (projectIfOpen()?.layers.toolsOff ?? []).filter(one => one.notHere).map(one => `adp/${one.tool}`),
    );
    return (pagePortal().views.servingTools?.(true) ?? []).filter(one => notHere.has(one.tool));
  },
  openToolSettings: () => {
    openSettings(PAGES.tools);
  },
  onSettings: onSettingsChanged,
  openAsText,
  windows: { body, element: id => panelElements[id], show, offered: id => pagePortal().panels.includes(id) },
  kinds: {
    of: KINDS,
    all: () => Object.values(pageStorage().catalogue.kinds),
    colour: iconColour,
    word: tool => present(WORD[tool], 'WORD[tool]'),
  },
  editors: { annotate, diffLocal, diffOfCommit, diffWithLocal, askConflicts },
  popups: { menu, menuAt, popupAt, closePopup, dialog, notice, closeNotice, toast, copy, MenuLine },
  get gitMissing() {
    return pagePortal().gitMissing;
  },
  sharedPage,
};

/* starts every part, once the page shows its project */
export function startParts(): void {
  for (const one of givenParts()) {
    one.start?.(reach);
  }
}
