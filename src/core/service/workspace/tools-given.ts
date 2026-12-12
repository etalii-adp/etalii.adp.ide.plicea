/* The tool sets the program is made with (etalii.adp spec 110, FR-020, src/tools/set.ts): the user portal's, the
   administration portal's, and the readers of folders that read with a parser for Node, which the program alone holds.
   adp-workspace.ts imports this first, so that every module it loads after finds them. */
import { provideTools } from '../../../tools/set';
import { SET as ADP } from '../../../tools/adp-users/service/tools-set';
import { SET as ADMIN } from '../../../tools/adp-admin/service/tools-set';
import { SET as BASE } from '../../../tools/base/service/tools-set';
import { SERVES as ADP_SERVES } from '../../../tools/adp-users/service/tools-serve';
import { SERVES as ADMIN_SERVES } from '../../../tools/adp-admin/service/tools-serve';
import { SERVES as BASE_SERVES } from '../../../tools/base/service/tools-serve';
import { provideStores } from './store-host';
import { READERS } from '../../../tools/adp-users/tools-html';
import { STATEMENTS as ADP_STATEMENTS } from '../../../tools/adp-users/tools-statements';
import { SERVED as ADP_SERVED } from '../../../tools/adp-users/service/tools-service';
import { MODULES } from '../../../tools/_service/tools-modules';
import { lendModules, type Statements } from '../../../tools/loaded';
import type { GivenTools } from '../../../tools/set';

/* the sets as the program comes with them, and what each tool of the user portal's says of itself, of which a project
   that runs a version of a tool of its own takes the other tools (tool-loading.ts) */
export const GIVEN: GivenTools = { user: ADP, admin: ADMIN, base: BASE, readers: READERS };
export const USER_STATEMENTS: Statements = { shared: ADP_STATEMENTS, served: ADP_SERVED };

provideTools(GIVEN);
/* what the service side of a version of a tool that is loaded asks of Plicea's own (src/tools/loaded.ts) */
lendModules(MODULES);
provideStores([...ADP_SERVES, ...ADMIN_SERVES, ...BASE_SERVES]);
