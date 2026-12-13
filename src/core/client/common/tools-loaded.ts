/* The versions of tools the project that is open runs, beside the ones Plicea comes with (src/tools/loaded.ts): the
   program that loaded a version serves its side for the pages, and this page takes it in in place of the tool it came
   with, as the Layers snapshot tells it, and back again once the project runs the one it came with. Plicea lends the
   code of such a version what it has of its own (tools-modules.generated.ts). */
import { provideTools } from '../../../tools/set';
import { SHOWN } from '../../../tools/adp-users/_client/tools-client.generated';
import { READS } from '../../../tools/adp-users/tools-reads.generated';
import { STATEMENTS } from '../../../tools/adp-users/tools-statements.generated';
import { SERVED } from '../../../tools/adp-users/_service/tools-service.generated';
import { MODULES } from '../../../tools/_client/tools-modules.generated';
import type { ToolClient } from '../../../tools/_client/statement';
import {
  importsRefused,
  lendModules,
  lentNow,
  packageAddress,
  sharedWithLoaded,
  type LoadedTool,
} from '../../../tools/loaded';
import { failed } from './ide/failed';
import type { LoadedFiles } from './ide/portal';
import { GIVEN_TO_PAGES } from './tools-given';

lendModules(MODULES);

/* the tools as this page came with them, which a version that is no longer run gives back */
const shown = SHOWN as Map<string, ToolClient>;
const reads = READS;
const BUNDLED_SHOWN = new Map(shown);
const BUNDLED_READS = { ...reads };
const STATEMENTS_OF = { shared: STATEMENTS, served: SERVED };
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
    /* what its code for the pages takes that this page does not lend: refused before the code runs, in the Problems */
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
  shown.clear();
  for (const [kind, tool] of BUNDLED_SHOWN) shown.set(kind, tool);
  for (const key of Object.keys(reads)) delete reads[key];
  Object.assign(reads, BUNDLED_READS);
  for (const link of document.querySelectorAll('link[data-tool-version]')) link.remove();
  for (const one of loaded) {
    const kind = one.shared.kind!.name;
    if (one.client) shown.set(kind, one.client);
    else shown.delete(kind);
    if (one.reads) reads[kind] = one.reads;
    else delete reads[kind];
    if (one.package.style) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = packageAddress(one.package.tool, one.package.version, one.package.style);
      link.dataset.toolVersion = `${one.package.tool}@${one.package.version}`;
      document.head.append(link);
    }
  }
  provideTools({ ...GIVEN_TO_PAGES, user: sharedWithLoaded(GIVEN_TO_PAGES.user, STATEMENTS_OF, loaded) });
  return true;
}
