/* The tool sets the worker of the online version is made with (etalii.adp spec 110, FR-020, src/tools/set.ts): those of the
   program, the readers of folders included, since the worker runs the program's own service with Node's modules
   replaced by shims. main.ts imports this first. */
import '../../service/backends/common/catalogue/icons-given';
import { provideTools } from '../../../tools/set';
import { SET as ADP } from '../../../tools/adp-users/_service/tools-set.generated';
import { SET as ADMIN } from '../../../tools/adp-admin/_service/tools-set.generated';
import { SET as BASE } from '../../../tools/base/_service/tools-set.generated';
import { SERVES as ADP_SERVES } from '../../../tools/adp-users/_service/tools-serve.generated';
import { SERVES as ADMIN_SERVES } from '../../../tools/adp-admin/_service/tools-serve.generated';
import { SERVES as BASE_SERVES } from '../../../tools/base/_service/tools-serve.generated';
import { provideStores } from '../../service/workspace/store-host';
import { READERS } from '../../../tools/adp-users/tools-html.generated';

provideTools({ user: ADP, admin: ADMIN, base: BASE, readers: READERS });
provideStores([...ADP_SERVES, ...ADMIN_SERVES, ...BASE_SERVES]);
