/* The tool sets the program and the online version's worker run with (etalii.adp spec 110, FR-020, src/tools/set.ts),
   taken from the packages of the tools of every set (etalii.adp spec 116, part I, T043; Peter, 2026-12-14;
   src/tools/packaged.ts): neither imports code of a tool, but the few files of system tools Plicea's own code holds.
   Each gives the sets this answers before it serves (src/service/adp-workspace.ts, src/core/client/worker/tools-given.ts),
   with the services of the storage contract the tools answer. tools-given.ts gives the bundled sets, which the unit
   tests run with. */
import '../common/catalogue/icons-given';
import { provideTools, type GivenTools } from '../../../tools/set';
import { MODULES } from '../../../tools/_service/tools-modules.generated';
import { MODULES as SERVING } from '../../../tools/_service/tools-serve-modules.generated';
import { lendModules, type Statements } from '../../../tools/loaded';
import { packagedSet, type PackageModule } from '../../../tools/packaged';
import { provideStores } from './store-host';
import type { StoreHost } from '../../../tools/_service/store-host';

export { PACKAGES } from '../../../tools/packaged';

/* Loads the tools of every set from their packages and gives the sets and the services of the storage they answer:
   answers them with the statements of every tool, which a project that runs a version of a tool of its own takes the
   others of. */
export async function packagedTools(module: PackageModule): Promise<{ tools: GivenTools; statements: Statements }> {
  const { sets, statements, readers, serves } = await packagedSet<StoreHost>(module, { serving: true });
  const tools: GivenTools = { ...sets, readers };
  provideTools(tools);
  provideStores(serves);
  return { tools, statements };
}

/* what the service side of a package and the services of the storage it answers ask of Plicea's own
   (src/tools/loaded.ts), lent before any package is loaded */
lendModules({ ...MODULES, ...SERVING });
