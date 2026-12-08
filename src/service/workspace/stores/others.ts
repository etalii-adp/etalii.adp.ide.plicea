/* The other stores of a real workspace (research R16, R19): the window's state kept per account and project in the
   data folder of the system, and what a real workspace does not have, refused in the words an IDE has for something
   that is not set up. */
import { join } from 'node:path';
import { create, fromJson, toJson, type JsonValue } from '@bufbuild/protobuf';
import { parse, stringify } from 'yaml';
import { Refused } from '../../../storage/backend';
import type { Call } from '../../backends/common/server/core';
import { Agent } from '../../../storage/gen/adp/storage/v1/agent_pb';
import { Workbench, WorkbenchSnapshotSchema } from '../../../storage/gen/adp/storage/v1/workbench_pb';
import { readKept, writeKept } from '../system';
import type { Opened } from './opened';
import { accountOf, type Workspace } from './shared';

export const NOT_CONNECTED = 'not-connected';

export function serveOthers(workspace: Workspace): void {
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
      await opened(request, call);
      const kept = await readKept(windowFile(account.id, request.projectId));
      if (!kept) return {};
      try {
        return fromJson(WorkbenchSnapshotSchema, parse(kept) as JsonValue, { ignoreUnknownFields: true });
      } catch {
        /* a file somebody changed by hand into what no window kept: the window opens as a new one */
        return {};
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
