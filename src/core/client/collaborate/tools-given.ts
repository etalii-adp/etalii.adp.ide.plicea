/* The tool sets the shared view of a collaboration is made with (etalii.adp spec 110, FR-020, src/tools/set.ts): the
   whole sets, since its storage holds the shared document in the page (client/collaborate/shared-view.ts) and reads and
   writes it with the forms on disk, as the service does. The user portal's tools come from their packages, served
   beside the pages (etalii.adp spec 116, part I, T044; src/tools/packaged.ts): main.ts imports this first, and joins
   once toolsGiven is done. */
import '../../service/common/catalogue/icons-given';
import { provideTools } from '../../../tools/set';
import { SET as ADMIN } from '../../../tools/adp-admin/_service/tools-set.generated';
import { SET as BASE } from '../../../tools/base/_service/tools-set.generated';
import { MODULES } from '../../../tools/_service/tools-modules.generated';
import { lendModules, setOfPackages } from '../../../tools/loaded';
import { packagedSet, PACKAGES } from '../../../tools/packaged';

/* what the service side of a package asks of Plicea's own, lent before any package is loaded */
lendModules(MODULES);
/* until the packages came, the page has the user portal's set without its tools: it joins once they are here */
provideTools({ user: setOfPackages([], { common: [], of: [] }).set, admin: ADMIN, base: BASE });

/* done once the sets are given: the modules of the packages, as they are served beside the folder of this page */
export const toolsGiven: Promise<void> = packagedSet(
  path => import(/* @vite-ignore */ new URL(`../${PACKAGES}/${path}`, location.href).href),
).then(({ set, readers }) => provideTools({ user: set, admin: ADMIN, base: BASE, readers }));
