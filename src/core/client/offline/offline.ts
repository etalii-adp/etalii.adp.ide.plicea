/* The page a portal answers with at every address while its administration portal is not set up (spec 101, FR-010):
   it says so, and leads nowhere. */
import { pageReady } from '../portal/nav';
import { startPage } from '../portal/page';

function start(): void {
  startPage();
  pageReady();
}

start();
