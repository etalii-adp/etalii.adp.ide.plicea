/* The tool sets the shared view of a collaboration is made with (etalii.adp spec 110, FR-020, src/tools/set.ts): the
   whole sets, since its storage holds the shared document in the page (client/collaborate/shared-view.ts) and reads and writes it
   with the forms on disk, as the service does. main.ts imports this first. */
import '../../service/common/catalogue/icons-given';
import { provideTools } from '../../../tools/set';
import { SET as ADP } from '../../../tools/adp-users/_service/tools-set.generated';
import { SET as ADMIN } from '../../../tools/adp-admin/_service/tools-set.generated';
import { SET as BASE } from '../../../tools/base/_service/tools-set.generated';

provideTools({ user: ADP, admin: ADMIN, base: BASE });
