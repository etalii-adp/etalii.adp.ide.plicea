/* The tool sets the worker of the online version is made with (etalii.adp spec 110, FR-020, src/tools/set.ts): those of the
   program, the readers of folders included, since the worker runs the program's own service with Node's modules
   replaced by shims. main.ts imports this first. */
import { provideTools } from '../../../tools/set';
import { SET as ADP } from '../../../tools/adp-users/service/tools-set';
import { SET as ADMIN } from '../../../tools/adp-admin/service/tools-set';
import { SET as BASE } from '../../../tools/base/service/tools-set';
import { SERVES as ADP_SERVES } from '../../../tools/adp-users/service/tools-serve';
import { SERVES as ADMIN_SERVES } from '../../../tools/adp-admin/service/tools-serve';
import { SERVES as BASE_SERVES } from '../../../tools/base/service/tools-serve';
import { provideStores } from '../../service/workspace/store-host';
import { READERS } from '../../../tools/adp-users/tools-html';

provideTools({ user: ADP, admin: ADMIN, base: BASE, readers: READERS });
provideStores([...ADP_SERVES, ...ADMIN_SERVES, ...BASE_SERVES]);
