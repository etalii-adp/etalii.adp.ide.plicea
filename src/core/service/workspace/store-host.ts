/* What the program hands a tool that answers a service of the storage contract (etalii.adp spec 113, FR-011,
   contracts/store-host.md): its workspace, which holds the server, the projects that are open, the accounts and its
   folders, with the few functions of the service a store tool uses besides. A store tool is made with what the
   program made: the project it is handed back is the one the workspace opened. */
import type { OpenedProject, StoreHost, StoreNode, StoreServer } from '../../../tools/_service/store-host';
import type { Node } from './nodes';
import { readOnly } from './nodes';
import { versionOf } from './text';
import { localPathOf } from './where';
import type { Opened } from './stores/opened';
import { carryOut } from './stores/history';
import { accountOf, type Workspace } from './stores/shared';
import type { Account } from './accounts';
import { serveNoGit } from './no-git';

/* the project a store tool hands back is one the workspace opened, so it is the workspace's own */
const own = (opened: OpenedProject): Opened => opened as unknown as Opened;

export function storeHost(workspace: Workspace): StoreHost {
  return {
    server: workspace.server as unknown as StoreServer,
    opened: {
      of: async (call, projectId) => (await workspace.opened.of(call, projectId)) as unknown as OpenedProject,
      changed: (projectId, paths, call, forGit) => workspace.opened.changed(projectId, paths, call, forGit),
      tellStatus: (opened, call) => workspace.opened.tellStatus(own(opened), call),
      set gitChanged(told: (opened: OpenedProject) => void) {
        workspace.opened.gitChanged = opened => told(opened as unknown as OpenedProject);
      },
      get gitChanged(): (opened: OpenedProject) => void {
        return opened => workspace.opened.gitChanged(own(opened));
      },
    },
    accounts: { byId: id => workspace.accounts.byId(id) },
    /* asked when a commit is made: the online version says who commits only once its visitor is known */
    commitsAs: account => workspace.commitsAs?.(account as Account),
    folders: workspace.folders,
    clock: workspace.clock,
    accountOf: call => accountOf(workspace, call),
    carryOut: (opened, call, label, steps, typed, kept) =>
      carryOut(workspace, own(opened), call, label, steps, typed, kept),
    readOnly: (link: StoreNode) => readOnly(link as Node),
    localPathOf,
    versionOf,
  };
}

/* the tools of the sets that answer a service of the storage contract (each set's _service/tools-serve.generated.ts): an entry
   point that runs the service gives them, beside its sets (tools-given.ts) */
let given: readonly ((host: StoreHost) => void)[] = [];
export function provideStores(serves: readonly ((host: StoreHost) => void)[]): void {
  given = serves;
}
/* every tool that was given answers its service for this workspace; where none answers Git, git is not available
   (no-git.ts) */
export function serveStores(workspace: Workspace): void {
  const host = storeHost(workspace);
  for (const serve of given) serve(host);
  serveNoGit(workspace.server);
}
