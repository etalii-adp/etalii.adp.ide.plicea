/* The tool sets the program is made with (etalii.adp spec 110, FR-020, src/tools/set.ts): the user portal's, the
   administration portal's, and the readers of folders that read with a parser for Node, which the program alone holds.
   adp-workspace.ts imports this first, so that every module it loads after finds them. */
import { provideTools } from '../../../tools/set';
import { SET as ADP } from '../../../tools/adp/service/tools-set';
import { SET as ADMIN } from '../../../tools/admin/service/tools-set';
import { SET as BASE } from '../../../tools/base/service/tools-set';
import { SERVES as ADP_SERVES } from '../../../tools/adp/service/tools-serve';
import { SERVES as ADMIN_SERVES } from '../../../tools/admin/service/tools-serve';
import { SERVES as BASE_SERVES } from '../../../tools/base/service/tools-serve';
import { provideStores } from './store-host';
import { READERS } from '../../../tools/adp/tools-html';

provideTools({ user: ADP, admin: ADMIN, base: BASE, readers: READERS });
provideStores([...ADP_SERVES, ...ADMIN_SERVES, ...BASE_SERVES]);
