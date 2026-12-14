/* The services of the storage contract the tools of the administration portal and the base set answer (etalii.adp
   spec 113, contracts/store-host.md): the program and the online version's worker give them where they start; a tool
   of the user portal answers none (tools.mjs). */
import { SERVES as ADMIN_SERVES } from '../../../tools/adp-admin/_service/tools-serve.generated';
import { SERVES as BASE_SERVES } from '../../../tools/base/_service/tools-serve.generated';
import { provideStores } from './store-host';

provideStores([...ADMIN_SERVES, ...BASE_SERVES]);
