/* The tool sets the program is made with (etalii.adp spec 110, FR-020, src/tools/set.ts): the user portal's, the
   administration portal's, and the readers of folders that read with a parser for Node, which the program alone holds.
   adp-workspace.ts imports this first, so that every module it loads after finds them. */
import '../common/catalogue/icons-given';
import { provideTools } from '../../../tools/set';
import { SET as ADP } from '../../../tools/adp-users/_service/tools-set.generated';
import { SET as ADMIN } from '../../../tools/adp-admin/_service/tools-set.generated';
import { SET as BASE } from '../../../tools/base/_service/tools-set.generated';
import { SERVES as ADP_SERVES } from '../../../tools/adp-users/_service/tools-serve.generated';
import { SERVES as ADMIN_SERVES } from '../../../tools/adp-admin/_service/tools-serve.generated';
import { SERVES as BASE_SERVES } from '../../../tools/base/_service/tools-serve.generated';
import { provideStores } from './store-host';
import { READERS } from '../../../tools/adp-users/tools-html.generated';
import { NAMED as ADP_NAMED, STATEMENTS as ADP_STATEMENTS } from '../../../tools/adp-users/tools-statements.generated';
import { NAMED as ADMIN_NAMED } from '../../../tools/adp-admin/tools-statements.generated';
import { NAMED as BASE_NAMED } from '../../../tools/base/tools-statements.generated';
import { SERVED as ADP_SERVED } from '../../../tools/adp-users/_service/tools-service.generated';
import { MODULES } from '../../../tools/_service/tools-modules.generated';
import { FACES } from '../../../tools/_service/tools-faces.generated';
import { lendFaces, lendModules, type Statements } from '../../../tools/loaded';
import type { GivenTools } from '../../../tools/set';

/* the sets as the program comes with them, and what each tool of the user portal's says of itself, of which a project
   that runs a version of a tool of its own takes the other tools (tool-loading.ts), with what every tool it comes with
   needs of the others */
export const GIVEN: GivenTools = { user: ADP, admin: ADMIN, base: BASE, readers: READERS };
export const USER_STATEMENTS: Statements = {
  shared: ADP_STATEMENTS,
  served: ADP_SERVED,
  named: { ...ADP_NAMED, ...ADMIN_NAMED, ...BASE_NAMED },
};

provideTools(GIVEN);
/* what the service side of a version of a tool that is loaded asks of Plicea's own (src/tools/loaded.ts) */
lendModules(MODULES);
/* and the public faces of its tools, which a program made of the packages lends from those (src/tools/packaged.ts) */
lendFaces(name => (name in FACES ? FACES[name as keyof typeof FACES]() : undefined));
provideStores([...ADP_SERVES, ...ADMIN_SERVES, ...BASE_SERVES]);
