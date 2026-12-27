/* The workbench: a window's own state, such as the selection, the open tabs and where the tool windows are. It is read
   when the window opens and kept a moment after it changed; nobody else is told of it. */
import { create } from '@bufbuild/protobuf';
import { type EditorLayout, Workbench, WorkbenchSnapshotSchema } from '../gen/adp/storage/v1/workbench_pb';
import type { Link, ProjectCall } from '../link';
import type { EditorsKept, WindowState } from '../views/documents';

/* the groups of the document area as the window keeps them, from what was read */
const editorsOf = (read: EditorLayout): EditorsKept => ({
  tabIds: [...read.tabIds],
  documentId: read.documentId,
  active: read.active,
  split: read.split,
  ratio: read.ratio,
  parts: read.parts.map(editorsOf),
});
/* every id of an item the groups name */
const idsOf = (kept: EditorsKept | undefined): string[] =>
  kept ? [kept.documentId, ...kept.tabIds, ...kept.parts.flatMap(idsOf)].filter(Boolean) : [];

/* how long after a change it is kept, so a run of changes is one write */
const KEEP_MS = 300;

/* What a window shows, as it was kept: the selection, the document, the tabs and what is expanded. */
export class WorkbenchStore {
  /* the state as it was read; a window takes it once, and hands in its own from then on */
  state: WindowState = {
    selectedId: '',
    documentId: '',
    tabIds: [],
    expandedIds: [],
    documentModes: {},
    views: {},
    ownViews: [],
    docks: {},
    active: {},
    hiddenSeverities: [],
    git: { branch: '', user: '', days: 0 },
    runTargetId: '',
    agentConversationId: '',
    documentWindows: [],
  };
  private kept = '';
  private timer: ReturnType<typeof setTimeout> | undefined;
  private next: (() => WindowState) | null = null;

  private readonly call: ProjectCall;
  /* a call that reads: it waits for no other store */
  private readonly ask: ProjectCall;

  constructor(link: Link, projectId: string) {
    this.call = link.of(projectId);
    this.ask = link.of(projectId, true);
  }

  async load(): Promise<void> {
    const snapshot = await this.ask(Workbench.method.read);
    this.state = {
      selectedId: snapshot.selectedId,
      documentId: snapshot.documentId,
      tabIds: [...snapshot.tabIds],
      expandedIds: [...snapshot.expandedIds],
      documentModes: { ...snapshot.documentModes },
      views: Object.fromEntries(
        Object.entries(snapshot.views).map(([id, view]) => [id, { x: view.x, y: view.y, k: view.k }]),
      ),
      ownViews: [...snapshot.ownViews],
      docks: { ...snapshot.docks },
      active: { ...snapshot.active },
      hiddenSeverities: [...snapshot.hiddenSeverities],
      git: { branch: snapshot.git?.branch ?? '', user: snapshot.git?.user ?? '', days: snapshot.git?.days ?? 0 },
      runTargetId: snapshot.runTargetId,
      commitMessage: snapshot.commitMessage,
      agentConversationId: snapshot.agentConversationId,
      editors: snapshot.editors ? editorsOf(snapshot.editors) : undefined,
      documentWindows: [...snapshot.documentWindows],
    };
    this.kept = JSON.stringify(this.state);
  }

  /* the ids of the items the state names, wherever they are in the hierarchy */
  named(): string[] {
    const { selectedId, documentId, runTargetId, tabIds, editors } = this.state;
    return [selectedId, documentId, runTargetId, ...tabIds, ...idsOf(editors)];
  }

  /* keeps the window's state a moment from now; read is asked for it then, so a run of changes is read once */
  keepSoon(read: () => WindowState): void {
    this.next = read;
    this.timer ??= setTimeout(() => {
      this.keepNow();
    }, KEEP_MS);
  }
  /* keeps it at once, as when the page is left */
  keepNow(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (!this.next) {
      return;
    }
    const state = this.next();
    const text = JSON.stringify(state);
    this.next = null;
    if (text === this.kept) {
      return;
    }
    this.kept = text;
    /* a write that does not arrive is no loss: the next change writes the whole state again */
    this.call(Workbench.method.write, { workbench: create(WorkbenchSnapshotSchema, state) }).catch(() => {
      this.kept = '';
    });
  }
}
