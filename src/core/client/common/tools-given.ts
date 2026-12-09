/* The tool sets the pages are made with (etalii.adp spec 110, FR-020, src/tools/set.ts): the user portal's and the
   administration portal's, for the backends a page runs in itself. No page reads a folder with a parser for Node, so
   the readers are not given here. Every page that loads the storage imports this first. */
import { provideTools } from '../../../tools/set';
import { SET as ADP } from '../../../tools/adp/service/tools-set';
import { SET as ADMIN } from '../../../tools/admin/service/tools-set';

provideTools({ user: ADP, admin: ADMIN });
