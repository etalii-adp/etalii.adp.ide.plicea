/* The tool sets the shared view of a collaboration is made with (etalii.adp spec 110, FR-020, src/core/loader/set.ts): the
   whole sets, since its storage holds the shared document in the page (client/collaborate/shared-view.ts) and reads and
   writes it with the forms on disk, as the service does. The tools of every set come from their packages, served
   beside the pages (etalii.adp spec 116, part I, T044; src/core/loader/packaged.ts), the user portal's views as well
   (common/page-tools-given.ts): main.ts imports this first, and joins once toolsGiven is done. What the packages take of
   Plicea's own is lent when a package first takes it, so the page carries none of their code before it joins. */
import '../../service/common/catalogue/icons-given';
import { provideTools, type GivenTools } from '../../loader/set';
import { MODULES_LATER } from 'plicea:lent/service-later';
import { lendLater, setOfPackages } from '../../loader/loaded';
import { setWithLoaded, type LoadedTool, type Statements } from '../../loader/tool-sets';
import { packagedSet, PACKAGES } from '../../loader/packaged';
import { givePageTools } from '../common/page-tools-given';
import { log } from '../../log';
import { repeated } from '../../platform/repeated';
import { present } from '../../platform/present';

/* what the service side of a package asks of Plicea's own, lent when a package first takes it */
lendLater(MODULES_LATER);
/* until the packages came, the page has the sets without their tools: it joins once they are here */
const none = () => setOfPackages([], { common: [], of: [] }).set;
provideTools({ user: none(), admin: none(), base: none() });

/* what keeps a tool from reading a document, by the name of its kind, filled once the packages came */
export const READS: Record<string, (document: unknown) => string | undefined> = {};

/* the sets as Plicea comes with them, once they are here */
let came: { readonly tools: GivenTools; readonly statements: Statements } | undefined;
/* Gives the sets with the tools the host of the collaboration sent (tools-sent.ts), once Plicea's own are here. */
export async function withTools(loaded: readonly LoadedTool[]): Promise<void> {
  await toolsGiven;
  const { tools, statements } = present(came, 'came');
  const user = setWithLoaded(tools.user, statements, loaded);
  Object.assign(READS, user.reads);
  provideTools({ ...tools, user });
}

/* done once the sets are given: the modules of the packages, as they are served beside the folder of this page, and the
   tools of the page */
export const toolsGiven: Promise<void> = Promise.all([
  packagedSet(
    path => repeated(() => import(/* @vite-ignore */ new URL(`../${PACKAGES}/${path}`, location.href).href)),
    {
      lacking: words => {
        log.error('tools', words);
      },
    },
  ),
  givePageTools(),
]).then(([{ sets, readers, statements }]) => {
  Object.assign(READS, sets.user.reads);
  came = { tools: { ...sets, readers }, statements };
  provideTools(came.tools);
});
