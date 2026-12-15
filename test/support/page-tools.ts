/* The tools of every set as a page has them (src/tools/_client/page-tools.ts), said from the tools' folders
   (tools-bundled.generated.ts), as a page says them from their packages: a test that reads what a page has of them
   imports this first, and awaits pageToolsReady where it needs the parts of the administration portal's and the base's,
   which a page brings as it starts (src/core/client/common/page-tools-given.ts). */
import { ADMIN_TOOLS, BASE_TOOLS, PAGE_TOOLS } from '../../src/tools/_client/page-tools';
import { BUNDLED } from '../../src/tools/adp-users/_client/tools-bundled.generated';
import { BUNDLED as ADMIN } from '../../src/tools/adp-admin/_client/tools-bundled.generated';
import { BUNDLED as BASE } from '../../src/tools/base/_client/tools-bundled.generated';

if (!PAGE_TOOLS.ready) PAGE_TOOLS.say(BUNDLED);
if (!ADMIN_TOOLS.ready) ADMIN_TOOLS.say(ADMIN);
if (!BASE_TOOLS.ready) BASE_TOOLS.say(BASE);

/* done once the administration portal's and the base's tools are here, but their views */
export const pageToolsReady = (): Promise<void> =>
  Promise.all([ADMIN_TOOLS.allReady(), BASE_TOOLS.allReady()]).then(() => undefined);
