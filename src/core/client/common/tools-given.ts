/* What the pages read of the tool sets (etalii.adp spec 110, FR-020, src/tools/set.ts): of the user portal's and the
   administration portal's sets only what the content of a project is read, written and shared with (SharedTools):
   the forms on disk, how a collaboration shares a document and how a document holds items of its own. The catalogue,
   the wizard, the starters and the folders are the service's, which runs in the worker or the program (modularity
   analysis F1). The pages that open a project
   import this first; the shared view is given the whole sets (collaborate/tools-given.ts), and the login, projects and
   wizard pages read nothing of a tool and import it not. */
import { provideTools, type GivenToPages } from '../../../tools/set';
import { FORMS as ADP_FORMS, UNNAMED as ADP_UNNAMED } from '../../../tools/adp-users/tools-disk.generated';
import { FORMS as ADMIN_FORMS, UNNAMED as ADMIN_UNNAMED } from '../../../tools/adp-admin/tools-disk.generated';
import { SHARED as ADP_SHARED } from '../../../tools/adp-users/_service/tools-collaborate.generated';
import { INSIDE as ADP_INSIDE } from '../../../tools/adp-users/_service/tools-inside.generated';
import { SHARED as ADMIN_SHARED } from '../../../tools/adp-admin/_service/tools-collaborate.generated';
import { INSIDE as ADMIN_INSIDE } from '../../../tools/adp-admin/_service/tools-inside.generated';
import { FORMS as BASE_FORMS } from '../../../tools/base/tools-disk.generated';
import { SHARED as BASE_SHARED } from '../../../tools/base/_service/tools-collaborate.generated';
import { INSIDE as BASE_INSIDE } from '../../../tools/base/_service/tools-inside.generated';

/* what the pages read of the sets as Plicea comes with them, of which a project that runs a version of a tool of its own
   takes the other tools (tools-loaded.ts) */
export const GIVEN_TO_PAGES: GivenToPages = {
  user: { forms: ADP_FORMS, unnamed: ADP_UNNAMED, collaborate: ADP_SHARED, insides: ADP_INSIDE },
  admin: { forms: ADMIN_FORMS, unnamed: ADMIN_UNNAMED, collaborate: ADMIN_SHARED, insides: ADMIN_INSIDE },
  base: { forms: BASE_FORMS, collaborate: BASE_SHARED, insides: BASE_INSIDE },
};
provideTools(GIVEN_TO_PAGES);
