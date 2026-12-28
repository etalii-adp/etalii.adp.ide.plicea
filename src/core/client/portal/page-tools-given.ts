/* The tools a page has (etalii.adp spec 116, part I, FR-034; src/core/loader/client/page-tools.ts), from their packages,
   served beside the pages (src/core/loader/client/page-packages.ts): those of the user portal, which can be taken away or
   run in another version, and those of the administration portal and the base, which come with Plicea at its version.
   The IDE page, the administration portal and the shared view of a collaboration await givePageTools before they
   start. What a package's code for the pages takes of the page is lent to it here (plicea:lent/client): what
   every page has at once, and the rest when a package first takes it. */
import { ADMIN_TOOLS, BASE_TOOLS, PAGE_TOOLS, type PageTool, type PageTools } from '../../loader/client/page-tools';
import { packagedPageTools, type PagePackageIndex } from '../../loader/client/page-packages';
import { MODULES, MODULES_LATER } from 'plicea:lent/client';
import { faceOwner, lendFaces, lendLater, lendModules } from '../../loader/loaded';
import { PAGE_INDEX, PACKAGES } from '../../loader/packaged';
import { failed } from './ide/failed';
import { present } from '../../platform/present';
import { repeated } from '../../platform/texts/repeated';

lendModules(MODULES);
lendLater(MODULES_LATER);
/* the page's tools of each set (src/tools/<set>/) */
const OF_SET: Readonly<Record<string, PageTools>> = {
  'adp-users': PAGE_TOOLS,
  libraries: PAGE_TOOLS,
  languages: PAGE_TOOLS,
  external: PAGE_TOOLS,
  'external/github': PAGE_TOOLS,
  'adp-admin': ADMIN_TOOLS,
  base: BASE_TOOLS,
  ide: BASE_TOOLS,
};
const ALL = [PAGE_TOOLS, ADMIN_TOOLS, BASE_TOOLS];
/* the public faces of the tools, from the version of each that runs on the page */
lendFaces(name => {
  const owner = faceOwner(name) ?? '';
  for (const tools of ALL) {
    const face = tools.faceOf(owner, name);
    if (face) {
      return face;
    }
  }
  return undefined;
});

/* the tools of a folder of packages (at, ending in /), as its index for the pages says them (page.js,
   scripts/tool-index.mjs), by the page's tools of their set */
async function pageToolsAt(at: string): Promise<Map<PageTools, PageTool[]>> {
  const index = (await repeated(() => import(/* @vite-ignore */ new URL(PAGE_INDEX, at).href))) as {
    default: PagePackageIndex;
  };
  const bySet = new Map<PageTools, PageTool[]>(ALL.map(tools => [tools, []]));
  const ofTool = new Map(index.default.tools.map(one => [one.tool, OF_SET[one.set ?? 'adp-users'] ?? PAGE_TOOLS]));
  for (const one of packagedPageTools(at, index.default, failed)) {
    present(bySet.get(ofTool.get(one.tool) ?? PAGE_TOOLS), 'bySet.get(ofTool.get(one.tool) ?? PAGE_TOOLS)').push(one);
  }
  return bySet;
}

/* Says the tools the page has, by the index of their packages, and brings all of those that come with Plicea at its
   version but their views: done once it did. Where the index cannot be read, the page has none of them, and says so
   in the Problems. */
export async function givePageTools(): Promise<void> {
  if (PAGE_TOOLS.ready) {
    return;
  }
  try {
    const bySet = await pageToolsAt(new URL(`../${PACKAGES}/`, location.href).href);
    for (const [tools, said] of bySet) {
      tools.say(said);
    }
    /* the items the documents of a kind hold are part of the hierarchy the page reads, and the base adds to the page
       what every page starts with */
    await Promise.all([PAGE_TOOLS.insidesReady(), ADMIN_TOOLS.allReady(), BASE_TOOLS.allReady()]);
  } catch (error) {
    for (const tools of ALL) {
      if (!tools.ready) {
        tools.say([]);
      }
    }
    failed(`The tools could not be loaded: ${error instanceof Error ? error.message : String(error)}`);
  }
}
