/* History, as the program answers it (FR-022; research R10): the commands a person carried out on a project's files in
   this session, the last of which Undo takes back from its journal and Redo carries out again. A command of another
   person, or of a session that is over, is not taken back from here. Undo is refused with `changed` and the file
   where a file the command touched is no longer as the command left it. */
import { ignored } from '../../../log';
import type { MessageInitShape } from '@bufbuild/protobuf';
import { Refused } from '../../../storage/backend';
import type { Call } from '../../calls/core';
import { History, HistorySnapshotSchema } from '../../../storage/gen/adp/storage/v1/history_pb';
import type { Done, Step } from '../files/write';
import type { CommandHistory, Opened } from './faces';
import { accountOf, type Workspace } from './shared';
import { present } from '../../../platform/present';

type SnapshotInit = MessageInitShape<typeof HistorySnapshotSchema>;

/* a command as the history keeps it, by the id of the call that carried it out */
interface Entry {
  id: string;
  done: Done;
  undone: boolean;
}
/* how many commands of a person are kept to be taken back */
const KEPT = 50;

/* the one file a command writes and nothing else, where it is such a command */
const onlyWrite = (done: Done): Extract<Step, { do: 'write' }> | undefined => {
  const [step, ...more] = done.steps;
  return step?.do === 'write' && !more.length ? step : undefined;
};

/* The commands each account carried out, as its history to undo and redo them. */
export class Commands implements CommandHistory {
  private readonly byAccount = new Map<string, Entry[]>();

  private of(accountId: string): Entry[] {
    let entries = this.byAccount.get(accountId);
    if (!entries) {
      this.byAccount.set(accountId, (entries = []));
    }
    return entries;
  }

  /* A command was carried out, by the call of this id, which is the name it can be taken back by. What was taken back
     before it can no longer be done again. A text that is saved again right after it was saved (typed) is one command
     with the save before it: Undo takes the file back to what it was before the person started on it. */
  async did(opened: Opened, accountId: string, id: string, done: Done, typed = false): Promise<void> {
    const entries = this.of(accountId);
    while (entries.at(-1)?.undone) {
      entries.pop();
    }
    const last = entries.at(-1);
    const [was, now] = [last && onlyWrite(last.done), onlyWrite(done)];
    if (typed && last && was && now && was.path === now.path && last.done.label === done.label) {
      last.done = await opened.changes.absorb(last.done, done);
      return;
    }
    entries.push({ id, done, undone: false });
    while (entries.length > KEPT) {
      await opened.changes.forget(present(entries.shift(), 'entries.shift()').done);
    }
  }

  /* the last command that was not taken back, and the first that was */
  private next(accountId: string): { undo?: Entry | undefined; redo?: Entry | undefined } {
    const entries = this.of(accountId);
    return { undo: entries.findLast(entry => !entry.undone), redo: entries.find(entry => entry.undone) };
  }

  snapshot(revision: number, accountId: string, user: string): SnapshotInit {
    const { undo, redo } = this.next(accountId);
    return {
      revision,
      entries: this.of(accountId).map(entry => ({
        id: entry.id,
        label: entry.done.label,
        user,
        undone: entry.undone,
      })),
      undoLabel: undo?.done.label ?? '',
      redoLabel: redo?.done.label ?? '',
    };
  }

  /* takes back the last command; with the id of a command, only when that one is the last. Answers what it touched. */
  async undo(opened: Opened, accountId: string, entryId: string): Promise<Done> {
    const { undo } = this.next(accountId);
    if (!undo) {
      throw new Refused('nothing', 'There is nothing to undo.');
    }
    if (entryId && undo.id !== entryId) {
      throw new Refused(
        'later-changes',
        'That cannot be undone by itself any more: something else was changed after it. Undo takes back the last change first.',
      );
    }
    await opened.changes.takeBack(undo.done);
    undo.undone = true;
    return undo.done;
  }
  async redo(opened: Opened, accountId: string): Promise<Done> {
    const { redo } = this.next(accountId);
    if (!redo) {
      throw new Refused('nothing', 'There is nothing to redo.');
    }
    redo.done = await opened.changes.carryOut(redo.done.label, redo.done.steps);
    redo.undone = false;
    return redo.done;
  }
}

/* tells a person's windows on a project what their history is now */
export function tellHistory(workspace: Workspace, opened: Opened, call: Call): void {
  const account = accountOf(workspace, call);
  const told = opened.commands.snapshot(++opened.revisions.history, account.id, account.name);
  workspace.server.emit(
    'History',
    opened.disk.id,
    present(told.revision, 'told.revision'),
    call,
    HistorySnapshotSchema,
    connection => (connection.account === account.id ? told : null),
  );
}

/* One command on a project's files at a time: each is worked out from the files as the one before it left them. */
export function inTurn<T>(opened: Opened, run: () => Promise<T>): Promise<T> {
  const next = opened.turn.then(run, run);
  opened.turn = next.catch(ignored('workspace/stores/history'));
  return next;
}

/* Carries out a command on a project's files: the steps as a whole or not at all, kept to be taken back, and what
   changed told to every window that has the project open. typed says it is a save of a text somebody is typing. */
export async function carryOut(
  workspace: Workspace,
  opened: Opened,
  call: Call,
  label: string,
  steps: readonly Step[],
  typed = false,
  kept = true,
): Promise<Done> {
  const done = await opened.changes.carryOut(label, steps);
  /* a write for a collaboration is no command of the person's: the collaboration keeps its steps (spec 102, R8) */
  if (kept) {
    await opened.commands.did(opened, accountOf(workspace, call).id, call.id, done, typed);
  } else {
    await opened.changes.forget(done);
  }
  tellHistory(workspace, opened, call);
  await workspace.opened.changed(opened.disk.id, done.touched, call);
  return done;
}

/* Has the workspace's server answer the calls of History: undo, redo and what they are called. */
export function serveHistory(workspace: Workspace): void {
  const { server } = workspace;
  const opened = (request: { projectId: string }, call: Call): Promise<Opened> =>
    workspace.opened.of(call, request.projectId);

  server.on(
    History.method.read,
    async (request, call) => {
      const project = await opened(request, call);
      const account = accountOf(workspace, call);
      return project.commands.snapshot(project.revisions.history, account.id, account.name);
    },
    true,
  );
  server.on(History.method.undo, async (request, call) => {
    const project = await opened(request, call);
    return inTurn(project, async () => {
      const done = await project.commands.undo(project, accountOf(workspace, call).id, request.entryId);
      tellHistory(workspace, project, call);
      await workspace.opened.changed(project.disk.id, done.touched, call);
      return { message: `Undid: ${done.label}` };
    });
  });
  server.on(History.method.redo, async (request, call) => {
    const project = await opened(request, call);
    return inTurn(project, async () => {
      const done = await project.commands.redo(project, accountOf(workspace, call).id);
      tellHistory(workspace, project, call);
      await workspace.opened.changed(project.disk.id, done.touched, call);
      return { message: `Redid: ${done.label}` };
    });
  });
}
