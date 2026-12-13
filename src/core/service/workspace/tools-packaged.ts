/* The tool sets the program and the online version's worker run with (etalii.adp spec 110, FR-020, src/tools/set.ts),
   where they take the tools of the user portal from their packages (etalii.adp spec 116, part I, T043;
   src/tools/packaged.ts): the administration portal's set and the base set as they come with them, and the user
   portal's made of the packages. Neither imports code of a tool of the user portal: each gives the sets this answers
   before it serves (src/service/adp-workspace.ts, src/core/client/worker/tools-given.ts). tools-given.ts gives the
   bundled sets, which the unit tests run with. */
import '../common/catalogue/icons-given';
import { provideTools, type GivenTools } from '../../../tools/set';
import { SET as ADMIN } from '../../../tools/adp-admin/_service/tools-set.generated';
import { SET as BASE } from '../../../tools/base/_service/tools-set.generated';
import { NAMED as ADMIN_NAMED } from '../../../tools/adp-admin/tools-statements.generated';
import { NAMED as BASE_NAMED } from '../../../tools/base/tools-statements.generated';
import { MODULES } from '../../../tools/_service/tools-modules.generated';
import { lendModules, type Statements } from '../../../tools/loaded';
import { packagedSet, type PackageModule } from '../../../tools/packaged';

export { PACKAGES } from '../../../tools/packaged';

/* Loads the user portal's tools from their packages and gives the sets: answers them with the statements of every tool,
   which a project that runs a version of a tool of its own takes the others of. */
export async function packagedTools(module: PackageModule): Promise<{ tools: GivenTools; statements: Statements }> {
  const { set, statements, readers } = await packagedSet(module);
  const tools: GivenTools = { user: set, admin: ADMIN, base: BASE, readers };
  provideTools(tools);
  return { tools, statements: { ...statements, named: { ...statements.named, ...ADMIN_NAMED, ...BASE_NAMED } } };
}

/* what the service side of a package asks of Plicea's own (src/tools/loaded.ts), lent before any package is loaded;
   the entry point that runs the service gives the services of the storage the bundled sets answer (stores-given.ts) */
lendModules(MODULES);
