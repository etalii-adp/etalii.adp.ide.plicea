/* The versions of tools the project that is open runs, beside the ones Plicea comes with (src/tools/loaded.ts): the
   program that loaded a version serves its side for the pages, and this page takes it in in place of the tool it came
   with, as the Layers snapshot tells it, and back again once the project runs the one it came with. Plicea lends the
   code of such a version what it has of its own (tools-modules.generated.ts). */
import { provideTools } from '../../../tools/set';
import { TOOLS_SHOWN } from '../../../tools/adp-users/_client/tools-client.generated';
import { KINDS_ONLY } from '../../../tools/adp-users/_client/tools-later.generated';
import { SHARING_OF } from '../../../tools/adp-users/_service/tools-collaborate.generated';
import { MODULES, MODULES_LATER } from '../../../tools/_client/tools-modules.generated';
import type { ToolClient } from '../../../tools/_client/statement';
import {
  importsRefused,
  lendFor,
  lendLater,
  lendModules,
  lentNow,
  packageAddress,
  sharedWithLoaded,
  type LoadedTool,
} from '../../../tools/loaded';
import { failed } from './ide/failed';
import type { LoadedFiles } from './ide/portal';
import { GIVEN_TO_PAGES, onFormsArrived, placeReads } from './tools-given';

lendModules(MODULES);
lendLater(MODULES_LATER);

/* the versions taken in last, which the sets are given with again whenever forms of the tools Plicea comes with came */
let given: readonly LoadedTool[] = [];
const provide = (): void =>
  provideTools({ ...GIVEN_TO_PAGES, user: sharedWithLoaded(GIVEN_TO_PAGES.user, statementsOf(), given) });
onFormsArrived(provide);

/* the tools as this page came with them, which a version that is no longer run gives back */
/* what a version takes the place of: the tool's statement, and how its documents were shared; the page carries no
   more of a tool's service than that (etalii.adp spec 116, part I) */
const statementsOf = () => ({
  shared: KINDS_ONLY,
  /* how the documents were shared, as far as that came already */
  served: Object.entries(SHARING_OF).map(([type, collaborate]) => ({ type, tool: { collaborate } })),
});
/* what was taken in last, by tool@version, so that what did not change is not taken in again */
let taken = '';

/* what a version's code for the pages holds */
interface ClientSide {
  readonly tool?: LoadedTool['shared'];
  readonly client?: ToolClient;
  readonly service?: LoadedTool['service'];
  readonly reads?: LoadedTool['reads'];
}

/* Takes in the versions a project runs that it did not come with, each by its tool and version, and gives back the
   tools it came with for the rest. Answers whether what the page shows changed; a version that cannot be taken in is
   left out, and the program says why in the project's Problems. */
export async function loadTools(versions: readonly LoadedFiles[]): Promise<boolean> {
  const now = versions
    .map(one => `${one.tool}@${one.version}`)
    .sort()
    .join(' ');
  if (now === taken) return false;
  taken = now;
  const loaded: (LoadedTool & { client?: ToolClient })[] = [];
  for (const { tool, version, client, style, clientImports } of versions) {
    if (!client) continue;
    /* what its code for the pages takes that this page does not lend: refused before the code runs, in the Problems;
       what the page lends only when a tool needs it is brought first */
    try {
      await lendFor(clientImports);
    } catch {
      failed(`${tool} ${version} is not run on this page: what it takes of this page could not be loaded.`);
      continue;
    }
    const refused = importsRefused(clientImports, lentNow());
    if (refused) {
      failed(`${tool} ${version} is not run on this page: ${refused}`);
      continue;
    }
    try {
      const made = (await import(packageAddress(tool, version, client))) as ClientSide;
      if (made.tool?.kind?.called !== tool) continue;
      loaded.push({
        package: { tool, version, plicea: '', client, ...(style ? { style } : {}) },
        shared: made.tool,
        ...(made.service ? { service: made.service } : {}),
        ...(made.reads ? { reads: made.reads } : {}),
        ...(made.client ? { client: made.client } : {}),
      });
    } catch {
      /* the program says in the project's Problems what went wrong; the page shows the tool it came with */
    }
  }
  const placed = new Map<string, ToolClient | undefined>();
  const readsOf = new Map<string, LoadedTool['reads']>();
  for (const link of document.querySelectorAll('link[data-tool-version]')) link.remove();
  for (const one of loaded) {
    const kind = one.shared.kind!.name;
    placed.set(kind, one.client);
    readsOf.set(kind, one.reads);
    if (one.package.style) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = packageAddress(one.package.tool, one.package.version, one.package.style);
      link.dataset.toolVersion = `${one.package.tool}@${one.package.version}`;
      document.head.append(link);
    }
  }
  TOOLS_SHOWN.place(placed);
  placeReads(readsOf);
  given = loaded;
  provide();
  return true;
}
