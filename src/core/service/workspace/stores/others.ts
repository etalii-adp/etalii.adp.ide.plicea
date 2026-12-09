/* The other stores of a real workspace (research R16, R19): the window's state kept per account and project in the
   data folder of the system, and what a real workspace does not have, refused in the words an IDE has for something
   that is not set up. */
import { join } from 'node:path';
import { create, fromJson, toJson, type JsonValue } from '@bufbuild/protobuf';
import { parse, stringify } from 'yaml';
import { Refused } from '../../../storage/backend';
import { BRIEF, briefKind } from '../../backends/common/catalogue/kinds';
import type { Call } from '../../common/core';
import { Agent } from '../../../storage/gen/adp/storage/v1/agent_pb';
import { Workbench, WorkbenchSnapshotSchema } from '../../../storage/gen/adp/storage/v1/workbench_pb';
import { readKept, writeKept } from '../system';
import type { Opened } from './opened';
import { accountOf, type NamedWindow, type Workspace } from './shared';

export const NOT_CONNECTED = 'not-connected';

/** `opensOnLevel`: a project opens for the first time on its first level, as the administration portal opens on its
    users, rather than on its root. */
export function serveOthers(workspace: Workspace, opensOnLevel = false): void {
  const { server } = workspace;
  const opened = (request: { projectId: string }, call: Call): Promise<Opened> =>
    workspace.opened.of(call, request.projectId);
  const refuse = (code: string, words: string) => (): never => {
    throw new Refused(code, words);
  };

  /* ---- the window's state: a person's own, of one project, on this computer ---- */
  const windowFile = (accountId: string, projectId: string): string => windowFileOf(workspace, accountId, projectId);
  server.on(
    Workbench.method.read,
    async (request, call) => {
      const account = accountOf(workspace, call);
      const project = await opened(request, call);
      const kept = await readKept(windowFile(account.id, request.projectId));
      if (!kept) return firstWindowOf(project, opensOnLevel, workspace.parts?.firstWindow);
      try {
        return fromJson(WorkbenchSnapshotSchema, parse(kept) as JsonValue, { ignoreUnknownFields: true });
      } catch {
        /* a file somebody changed by hand into what no window kept: the window opens as a new one */
        return firstWindowOf(project, opensOnLevel, workspace.parts?.firstWindow);
      }
    },
    true,
  );
  server.on(Workbench.method.write, async (request, call) => {
    const account = accountOf(workspace, call);
    await opened(request, call);
    const state = request.workbench ?? create(WorkbenchSnapshotSchema);
    await writeKept(windowFile(account.id, request.projectId), stringify(toJson(WorkbenchSnapshotSchema, state)));
    return {};
  });

  /* ---- the agent: the one that is connected answers (shared.ts, AgentPart); none is on a computer ---- */
  if (workspace.parts?.agent) workspace.parts.agent(workspace);
  else {
    server.on(
      Agent.method.read,
      async (request, call) => {
        await opened(request, call);
        return { revision: 1 };
      },
      true,
    );
    server.on(Agent.method.ask, refuse(NOT_CONNECTED, 'No agent is connected to this workspace.'));
    const noConversation = refuse('gone', 'That conversation is not here.');
    server.on(Agent.method.readConversation, noConversation);
    server.on(Agent.method.rename, noConversation);
    server.on(Agent.method.delete, noConversation);
  }
}

/** Where a person's window of one project is kept, on this computer. */
export const windowFileOf = (workspace: Workspace, accountId: string, projectId: string): string =>
  join(workspace.folders.data, 'accounts', accountId, 'projects', projectId, 'window.yaml');

/* the window of a project a person opens for the first time: the project selected and showing, with its root open,
   as a project opens in a JetBrains IDE; or its first level showing, where that is what the project is for. A project
   that has every item the named window has a tab of opens as that window (shared.ts, parts.firstWindow). */
async function firstWindowOf(opened: Opened, onLevel: boolean, named?: NamedWindow) {
  const { disk } = opened;
  if (named) {
    await disk.whole();
    const ids = new Map<string, string>();
    /* the root by the name it has in the window, the first that is open, as a copy is named otherwise */
    if (named.expanded[0]) ids.set(named.expanded[0], disk.root.id);
    for (const item of await disk.items(disk.all()))
      if (item.name && item.id && !ids.has(item.name)) ids.set(item.name, item.id);
    if (named.tabs.every(name => ids.has(name)) && ids.has(named.selected) && ids.has(named.document)) {
      const known = (names: readonly string[]): string[] => names.flatMap(name => ids.get(name) ?? []);
      return create(WorkbenchSnapshotSchema, {
        selectedId: ids.get(named.selected),
        documentId: ids.get(named.document),
        tabIds: known(named.tabs),
        expandedIds: known(named.expanded),
      });
    }
  }
  const children = await disk.children(disk.root);
  const levels = children.filter(child => disk.isLevel(child));
  const shown = (onLevel ? levels[0] : undefined) ?? disk.root;
  /* a project the New Project wizard made opens with its brief beside it, which says what the wizard was told */
  const brief =
    shown === disk.root
      ? children.find(child => child.found.name === BRIEF && disk.kind(child)?.name === briefKind())
      : undefined;
  return create(WorkbenchSnapshotSchema, {
    /* the root is what is selected, so a click on the level that shows selects it rather than closing it */
    selectedId: disk.root.id,
    documentId: shown.id,
    tabIds: brief ? [shown.id, brief.id] : [shown.id],
    /* the root open; where the window opens on a level, its levels too, as the administration portal shows its users */
    expandedIds: onLevel ? [disk.root.id, ...levels.map(level => level.id)] : [disk.root.id],
  });
}
