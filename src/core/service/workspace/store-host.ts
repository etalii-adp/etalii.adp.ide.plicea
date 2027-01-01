/* What the program hands a tool that answers a service of the storage contract (etalii.adp spec 113, FR-011,
   contracts/store-host.md): its workspace, which holds the server, the projects that are open, the accounts and its
   folders, with the few functions of the service a store tool uses besides. A store tool is made with what the
   program made: the project it is handed back is the one the workspace opened. */
import { join } from 'node:path';
import { readBytes, stat } from '../../files';
import type { OpenedProject, StoreHost, StoreLinks, StoreNode } from '../../platform/service/store-host';
import { userTools } from '../../loader/set';
import type { ItemsForm } from '../../platform/service/items';
import type { Node } from './nodes';
import { readOnly, readThrough } from './nodes';
import { versionOf } from './files/text';
import { localPathOf } from './files/where';
import type { Opened } from './stores/opened';
import { carryOut, inTurn } from './stores/history';
import { documentOf } from './stores/content';
import { linkSteps } from './stores/content/saving';
import { readKept, writeKept } from './system';
import * as text from './files/text';
import { accountOf, type Workspace } from './stores/shared';
import type { Account } from './accounts';
import { serveNoGit } from './no-git';
import { knownAs } from '../../platform/fields';

/* the project a store tool hands back is one the workspace opened, so it is the workspace's own */
const own = (opened: OpenedProject): Opened => knownAs(opened);

/* the form of the items of an element's document, where its tool lists items and the document is a file of the
   project that can be written */
function itemsFormOf(opened: Opened, node: Node): ItemsForm<unknown> | undefined {
  if (node.out || readThrough(node.via) || opened.disk.linkAt(node.path) || !documentOf(opened.disk, node)) {
    return undefined;
  }
  const kind = opened.disk.kind(node);
  return kind ? userTools().items?.[kind.name] : undefined;
}

/* what the tool that links items of documents is handed (StoreLinks): the program's own documents and its data folder,
   and the content store's writes, which ask it what follows each */
function linksHost(workspace: Workspace): StoreLinks {
  const node = (link: StoreNode): Node => link as Node;
  return {
    /* a document its tool cannot read, or whose check was stopped, is not read for its items either */
    holders: opened =>
      own(opened)
        .disk.all()
        .filter(one => !one.wrong && itemsFormOf(own(opened), one)),
    elements: opened =>
      own(opened)
        .disk.all()
        .filter(one => one.parent && !one.out && !readThrough(one.via) && !own(opened).disk.linkAt(one.path)),
    formOf: (opened, link) => itemsFormOf(own(opened), node(link)),
    documentOf: (opened, link) => documentOf(own(opened).disk, node(link)),
    kindOf: (opened, link) => own(opened).disk.kind(node(link))?.name ?? '',
    above: (_opened, link) => {
      const names: string[] = [];
      for (let at = node(link).parent; at?.parent; at = at.parent) {
        names.unshift(at.found.name);
      }
      return names;
    },
    seen: async (opened, link) => {
      try {
        const path = documentOf(own(opened).disk, node(link));
        if (path === undefined) {
          return undefined;
        }
        const about = await stat(await own(opened).disk.absolute(path));
        return `${about.mtimeMs}:${about.size}`;
      } catch {
        return undefined;
      }
    },
    read: async (opened, link) => {
      const path = documentOf(own(opened).disk, node(link)) ?? link.path;
      const bytes = await readBytes(await own(opened).disk.absolute(path));
      const read = text.read(bytes, path);
      return 'notText' in read ? { notText: read.notText } : { text: read.text, version: text.versionOf(bytes) };
    },
    kept: name => readKept(join(workspace.folders.data, name)),
    keep: (name, kept) => writeKept(join(workspace.folders.data, name), kept),
    inTurn: (opened, run) => inTurn(own(opened), run),
    write: async (opened, call, label, changes) => {
      const steps = await linkSteps(own(opened), changes);
      if (steps.length) {
        await carryOut(workspace, own(opened), call, label, steps);
      }
    },
    set follow(follows: StoreLinks['follow']) {
      workspace.follows = (opened, path, written) => follows(knownAs(opened), path, written);
    },
    get follow(): StoreLinks['follow'] {
      return async (opened, path, written) => (await workspace.follows?.(own(opened), path, written)) ?? [];
    },
    set named(names: StoreLinks['named']) {
      workspace.names = (opened, nodeId, name) => names(knownAs(opened), nodeId, name);
    },
    get named(): StoreLinks['named'] {
      return async (opened, nodeId, name) => (await workspace.names?.(own(opened), nodeId, name)) ?? [];
    },
  };
}

/* What the stores of the tools are given of a workspace: its server, links and opened projects. */
export function storeHost(workspace: Workspace): StoreHost {
  return {
    server: workspace.server,
    links: linksHost(workspace),
    opened: {
      of: async (call, projectId) => knownAs(await workspace.opened.of(call, projectId)),
      changed: (projectId, paths, call, forGit) => workspace.opened.changed(projectId, paths, call, forGit),
      tellStatus: (opened, call) => workspace.opened.tellStatus(own(opened), call),
      set gitChanged(told: (opened: OpenedProject) => void) {
        workspace.opened.gitChanged = opened => {
          told(knownAs(opened));
        };
      },
      get gitChanged(): (opened: OpenedProject) => void {
        return opened => {
          workspace.opened.gitChanged(own(opened));
        };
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

/* the tools of the sets that answer a service of the storage contract (each tool's service/serve.ts): an entry
   point that runs the service gives them, beside its sets (tools-given.ts) */
let given: ReadonlyArray<(host: StoreHost) => void> = [];
/* Sets the services the tools give, which serveStores has answer for each workspace. */
export function provideStores(serves: ReadonlyArray<(host: StoreHost) => void>): void {
  given = serves;
}
/* every tool that was given answers its service for this workspace; where none answers Git, git is not available
   (no-git.ts) */
export function serveStores(workspace: Workspace): void {
  const host = storeHost(workspace);
  for (const serve of given) {
    serve(host);
  }
  serveNoGit(workspace.server);
}
