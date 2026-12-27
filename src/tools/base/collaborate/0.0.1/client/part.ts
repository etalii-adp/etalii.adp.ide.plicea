/* What collaborate adds to the page (etalii.adp spec 113, PagePart): the sharing of documents, which the shell asks
   whether and with how many an item is shared, for Undo in a shared document and for the end of every sharing, and
   the capability a tool offers Collaborate and draws the others' presence with (the page's collaborate capability); and
   the presence the shared view of a guest draws. */
import type { Item, PagePart, PageSharing } from '../../../../../core/client/common/tool/kit';
import { changedShared, hostings } from './hosted';
import { GuestPresence } from './guest';
import { collaboratePanel } from './panel';
import { collaborateOf, followingOf } from './presence';
import { reachOf } from './reach';
import { ScopeHosting } from './scope-hosting';
import { sharedFormOf } from '../service/forms';

/* the collaboration whose steps Undo takes back in a document: of a shared document, but not of the canvas of a shared
   area or group, whose changes are the project's */
const ownSteps = (item: Item) => (item.children ? undefined : hostings().of(item));
let capability: ReturnType<typeof collaborateOf> | undefined;
let following: ReturnType<typeof followingOf> | undefined;
const sharing: PageSharing = {
  get collaborate() {
    return (capability ??= collaborateOf(hostings(), collaboratePanel));
  },
  get whereabouts() {
    return (following ??= followingOf(hostings()));
  },
  sharedBy: item => hostings().of(item)?.collaboration.roster().length ?? 0,
  shares: item => !!hostings().of(item),
  closed: item => {
    const own = hostings().started(item);
    if (own && !(own instanceof ScopeHosting)) {
      void hostings().stop(item);
    }
  },
  stopAll: () => void hostings().stopAll(),
  watch: changed => void hostings().watchAll(changed),
  summary: () => hostings().summary(),
  undo: (item, again) => ownSteps(item)?.collaboration.hostUndo(again, item.id),
  labels: item => ownSteps(item)?.collaboration.hostLabels(item.id),
  changed: changedShared,
};

export const part: PagePart = {
  start: reachOf,
  sharing,
  guest: collaboration => new GuestPresence(collaboration),
  formOf: sharedFormOf,
};
