/* History: the commands that changed the project, taking the last one back, and doing it again. */
import { History, HistorySnapshotSchema, type HistorySnapshot } from '../../gen/adp/storage/v1/history_pb';
import type { Link, ProjectCall } from '../../link';
import type { Done } from '../../views/documents';

/* What Undo and Redo of a project would do, and the calls that do it. */
export class HistoryStore {
  revision = 0;
  /* what Undo would take back and Redo would do again, in a few words; empty when there is nothing */
  undoLabel = '';
  redoLabel = '';

  private readonly call: ProjectCall;
  /* reads it again */
  readonly load: () => Promise<void>;

  constructor(link: Link, projectId: string) {
    this.call = link.of(projectId);
    this.load = link.snapshots(
      'History',
      projectId,
      HistorySnapshotSchema,
      () => link.of(projectId, true)(History.method.read),
      snapshot => {
        this.take(snapshot);
      },
    );
  }

  /* takes back the last change; with the name of a change, only when that one is the last */
  undo(change = ''): Promise<Done> {
    return this.call(History.method.undo, { entryId: change });
  }
  redo(): Promise<Done> {
    return this.call(History.method.redo);
  }

  private take(h: HistorySnapshot): void {
    this.revision = h.revision;
    this.undoLabel = h.undoLabel;
    this.redoLabel = h.redoLabel;
  }
}
