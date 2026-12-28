/* The tool sets the unit tests and the programs they build run with (etalii.adp spec 110, FR-020, src/core/loader/set.ts):
   every tool of every set taken from its folder while the test is bundled (scripts/tools.mjs, plicea:tools), each as its
   package holds it, made into the sets as the program makes them of the packages (src/core/loader/packaged.ts, sourcedSet).
   The program itself and the online version's worker load the packages (tools-packaged.ts). test/unit/tools-given.ts
   imports this first, so that every module it loads after finds them. */
import '../../catalogue/icons-given';
import { TOOLS, COMMON } from 'plicea:tools';
import { MODULES } from 'plicea:lent/service';
import { provideTools } from '../../../loader/set';
import { provideStores } from '../store-host';
import { log } from '../../../log';
import { givenHere, lendModules } from '../../../loader/loaded';
import type { Statements } from '../../../loader/tool-sets';
import { sourcedSet } from '../../../loader/packaged';
import type { GivenTools } from '../../../loader/set';
import type { StoreHost } from '../../../platform/service/store-host';

/* what a version of a tool that is loaded asks of Plicea's own (src/core/loader/loaded.ts), lent before any is loaded */
lendModules(MODULES);
const { sets, statements, readers, serves } = sourcedSet<StoreHost>(TOOLS, COMMON, {
  lacking: words => {
    log.error('tools', words);
  },
});

/* the sets as the program comes with them, and what each tool of the user portal's says of itself, of which a project
   that runs a version of a tool of its own takes the other tools (tool-loading.ts), with what every tool it comes with
   needs of the others */
export const GIVEN: GivenTools = givenHere({ ...sets, readers }, statements, 'local');
export const USER_STATEMENTS: Statements = statements;

provideTools(GIVEN);
provideStores(serves);
