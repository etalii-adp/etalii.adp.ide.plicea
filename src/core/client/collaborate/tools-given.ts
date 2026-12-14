/* The tool sets the shared view of a collaboration is made with (etalii.adp spec 110, FR-020, src/tools/set.ts): the
   whole sets, since its storage holds the shared document in the page (client/collaborate/shared-view.ts) and reads and
   writes it with the forms on disk, as the service does. The user portal's tools come from their packages, served
   beside the pages (etalii.adp spec 116, part I, T044; src/tools/packaged.ts), their views as well
   (common/page-tools-given.ts): main.ts imports this first, and joins once toolsGiven is done. What the packages take of
   Plicea's own is lent when a package first takes it, so the page carries none of their code before it joins. */
import '../../service/common/catalogue/icons-given';
import { provideTools } from '../../../tools/set';
import { SET as ADMIN } from '../../../tools/adp-admin/_service/tools-set.generated';
import { SET as BASE } from '../../../tools/base/_service/tools-set.generated';
import { MODULES_LATER } from '../../../tools/_service/tools-modules-later.generated';
import { lendLater, setOfPackages } from '../../../tools/loaded';
import { packagedSet, PACKAGES } from '../../../tools/packaged';
import { givePageTools } from '../common/page-tools-given';

/* what the service side of a package asks of Plicea's own, lent when a package first takes it */
lendLater(MODULES_LATER);
/* until the packages came, the page has the user portal's set without its tools: it joins once they are here */
provideTools({ user: setOfPackages([], { common: [], of: [] }).set, admin: ADMIN, base: BASE });

/* what keeps a tool from reading a document, by the name of its kind, filled once the packages came */
export const READS: Record<string, (document: unknown) => string | undefined> = {};

/* done once the sets are given: the modules of the packages, as they are served beside the folder of this page, and the
   tools of the page */
export const toolsGiven: Promise<void> = Promise.all([
  packagedSet(path => import(/* @vite-ignore */ new URL(`../${PACKAGES}/${path}`, location.href).href)),
  givePageTools(),
]).then(([{ set, readers }]) => {
  Object.assign(READS, set.reads);
  provideTools({ user: set, admin: ADMIN, base: BASE, readers });
});
