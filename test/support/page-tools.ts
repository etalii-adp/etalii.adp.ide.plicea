/* The tools of the user portal as a page has them (src/tools/_client/page-tools.ts), said from the tools' folders
   (tools-bundled.generated.ts), as a page says them from their packages: a test that reads what a page has of them
   imports this first. */
import { PAGE_TOOLS } from '../../src/tools/_client/page-tools';
import { BUNDLED } from '../../src/tools/adp-users/_client/tools-bundled.generated';

if (!PAGE_TOOLS.ready) PAGE_TOOLS.say(BUNDLED);
