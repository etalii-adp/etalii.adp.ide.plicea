/* The other stores of a real workspace (research R16, R19): the settings of the levels as the files hold them, the
   window's state kept per account and project in the data folder of the system, and what a real workspace does not
   have yet or does not have at all, each refused in the words an IDE has for something that is not set up. */
import { join } from 'node:path';
import { create, fromJson, toJson, type JsonValue } from '@bufbuild/protobuf';
import { parse, stringify } from 'yaml';
import { Refused } from '../../src/storage/backend';
import { projectWizard } from '../../src/storage/backends/common/catalogue';
import type { Call } from '../../src/storage/backends/common/server/core';
import { Agent } from '../../src/storage/gen/adp/storage/v1/agent_pb';
import { Catalogue } from '../../src/storage/gen/adp/storage/v1/catalogue_pb';
import { Git } from '../../src/storage/gen/adp/storage/v1/git_pb';
import { History } from '../../src/storage/gen/adp/storage/v1/history_pb';
import { Levels } from '../../src/storage/gen/adp/storage/v1/levels_pb';
import { Workbench, WorkbenchSnapshotSchema } from '../../src/storage/gen/adp/storage/v1/workbench_pb';
import { readKept, writeKept } from '../system';
import type { Opened } from './opened';
import { accountOf, type Workspace } from './shared';

export const NOT_YET = 'not-yet';
export const NOT_CONNECTED = 'not-connected';

export function serveOthers(workspace: Workspace): void {
  const { server } = workspace;
  const opened = (request: { projectId: string }, call: Call): Promise<Opened> =>
    workspace.opened.of(call, request.projectId);
  const refuse = (code: string, words: string) => (): never => {
    throw new Refused(code, words);
  };

  /* ---- levels: read from .adp and .user.adp ---- */
  server.on(
    Levels.method.read,
    async (request, call) => {
      const { disk, revisions } = await opened(request, call);
      await disk.levelsRead();
      return { revision: revisions.levels, levels: disk.levels() };
    },
    true,
  );
  const levelsNotYet = refuse(
    NOT_YET,
    'This version of the program shows a project and does not change its files yet.',
  );
  server.on(Levels.method.setView, levelsNotYet);
  server.on(Levels.method.setShowAll, levelsNotYet);
  server.on(Levels.method.setLayout, levelsNotYet);
  server.on(Levels.method.resetLayout, levelsNotYet);
  server.on(Levels.method.addNote, levelsNotYet);
  server.on(Levels.method.changeNote, levelsNotYet);
  server.on(Levels.method.removeNote, levelsNotYet);

  /* ---- the window's state: a person's own, of one project, on this computer ---- */
  const windowFile = (accountId: string, projectId: string): string =>
    join(workspace.folders.data, 'accounts', accountId, 'projects', projectId, 'window.yaml');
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

  /* ---- git and the history of commands: read as nothing yet ---- */
  server.on(
    Git.method.read,
    async (request, call) => {
      const { disk } = await opened(request, call);
      return { revision: 1, branch: disk.where.ref, people: [accountOf(workspace, call).name] };
    },
    true,
  );
  const gitNotYet = refuse(NOT_YET, 'This version of the program does not run git yet. Use git in a terminal.');
  server.on(Git.method.commit, gitNotYet);
  server.on(Git.method.push, gitNotYet);
  server.on(Git.method.pull, gitNotYet);
  server.on(Git.method.fetch, gitNotYet);
  server.on(Git.method.rollback, gitNotYet);
  server.on(Git.method.setIgnored, gitNotYet);

  server.on(
    History.method.read,
    async (request, call) => {
      await opened(request, call);
      return { revision: 1 };
    },
    true,
  );
  const nothingToUndo = refuse('nothing', 'There is nothing to take back.');
  server.on(History.method.undo, nothingToUndo);
  server.on(History.method.redo, nothingToUndo);

  /* ---- the agent: none is connected ---- */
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

  /* ---- the New Project wizard: what it asks is the product's; what it makes is the step that writes files ---- */
  const wizard = projectWizard();
  server.on(Catalogue.method.readProjectWizard, () => wizard);
}
