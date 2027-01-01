/* The tool sets the program and the online version's worker run with (etalii.adp spec 110, FR-020, src/core/loader/set.ts),
   taken from the packages of the tools of every set (etalii.adp spec 116, part I, T043; Peter, 2026-12-14;
   src/core/loader/packaged.ts): neither imports code of a tool, but the few files of system tools Plicea's own code holds.
   Each gives the sets this answers before it serves (src/service/adp-workspace.ts, src/core/client/worker/tools-given.ts),
   with the services of the storage contract the tools answer. tools-given.ts gives the bundled sets, which the unit
   tests run with. */
import '../../catalogue/icons-given';
import { provideTools, type CheckingApart, type GivenTools } from '../../../loader/set';
import { MODULES } from 'plicea:lent/service';
import { MODULES as SERVING } from 'plicea:lent/serve';
import { givenHere, lendModules } from '../../../loader/loaded';
import { codeOf, setWithLoaded, type Statements } from '../../../loader/tool-sets';
import { loadedOfSent, type ToolSent } from '../../../loader/sent';
import { packagedSet, type PackageModule } from '../../../loader/packaged';
import { provideStores } from '../store-host';
import { log } from '../../../log';
import type { ToolPlace } from '../../../platform/kind';
import type { StoreHost } from '../../../platform/service/store-host';

export { PACKAGES } from '../../../loader/packaged';

/* Loads the tools of every set from their packages and gives the sets and the services of the storage they answer:
   answers them with the statements of every tool, which a project that runs a version of a tool of its own takes the
   others of. The tools that do not run at the place that asks (src/core/platform/kind.ts, ToolPlace) are off there. */
export async function packagedTools(
  module: PackageModule,
  place: ToolPlace,
  { forGuest = false, checking }: { readonly forGuest?: boolean; readonly checking?: CheckingApart } = {},
): Promise<{ tools: GivenTools; statements: Statements }> {
  const { sets, statements, readers, serves } = await packagedSet<StoreHost>(module, {
    serving: true,
    /* a tool that lacks a tool it cannot run without is written down before the code of any tool runs */
    lacking: words => {
      log.error('tools', words);
    },
  });
  const tools = { ...givenHere({ ...sets, readers }, statements, place, forGuest), ...(checking ? { checking } : {}) };
  provideTools(tools);
  provideStores(serves);
  return { tools, statements };
}

/* Gives the sets with the tools the host of a collaboration sent its guest, in the worker of the guest's page. */
export async function withSent(
  { tools, statements }: { tools: GivenTools; statements: Statements },
  sent: readonly ToolSent[],
): Promise<void> {
  const loaded = await loadedOfSent(sent);
  provideTools({ ...tools, loaded: codeOf(loaded), user: setWithLoaded(tools.user, statements, loaded) });
}

/* what the service side of a package and the services of the storage it answers ask of Plicea's own
   (src/core/loader/loaded.ts), lent before any package is loaded */
lendModules({ ...MODULES, ...SERVING });
