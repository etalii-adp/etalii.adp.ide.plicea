/* The tools of the user portal a page has (etalii.adp spec 116, part I, FR-034; src/tools/_client/page-tools.ts), from
   their packages, served beside the pages (src/tools/_client/page-packages.ts): the IDE page, the administration portal
   and the shared view of a collaboration await givePageTools before they start. What a package's code for the pages
   takes of the page is lent to it here (tools-modules.generated.ts): what every page has at once, and the rest when a
   package first takes it. */
import { PAGE_TOOLS } from '../../../tools/_client/page-tools';
import { packagedPageTools, type PagePackageIndex } from '../../../tools/_client/page-packages';
import { MODULES, MODULES_LATER } from '../../../tools/_client/tools-modules.generated';
import { lendFaces, lendLater, lendModules, pageFaceOwner } from '../../../tools/loaded';
import { PAGE_INDEX, PACKAGES } from '../../../tools/packaged';
import { failed } from './ide/failed';

lendModules(MODULES);
lendLater(MODULES_LATER);
/* the public faces of the user portal's tools, from the version of each that runs on the page */
lendFaces(name => PAGE_TOOLS.faceOf(pageFaceOwner(name) ?? '', name));

/* the tools of a folder of packages (at, ending in /), as its index for the pages says them (page.js,
   scripts/tool-index.mjs) */
async function pageToolsAt(at: string) {
  const index = (await import(/* @vite-ignore */ new URL(PAGE_INDEX, at).href)) as { default: PagePackageIndex };
  return packagedPageTools(at, index.default, failed);
}

/* Says the tools of the user portal the page has, by the index of their packages: done once it did. Where the index
   cannot be read, the page has none of them, and says so in the Problems. */
export async function givePageTools(): Promise<void> {
  if (PAGE_TOOLS.ready) return;
  try {
    PAGE_TOOLS.say(await pageToolsAt(new URL(`../${PACKAGES}/`, location.href).href));
    /* the items the documents of a kind hold are part of the hierarchy the page reads */
    await PAGE_TOOLS.insidesReady();
  } catch (error) {
    if (!PAGE_TOOLS.ready) PAGE_TOOLS.say([]);
    failed(
      `The tools of the user portal could not be loaded: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
