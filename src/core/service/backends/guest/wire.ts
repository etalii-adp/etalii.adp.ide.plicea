/* What stands between a guest's page and the worker that holds the shared project (etalii.adp spec 102; spec 109,
   contracts/backends.md): it refuses what a guest may not ask, hands a change of the guest on to the host, and says of
   Undo and Redo what the host says, since the steps are the host's. Every other call is the program's to answer. */
import {
  clone,
  create,
  fromBinary,
  toBinary,
  type DescMessage,
  type DescMethodUnary,
  type MessageInitShape,
  type MessageShape,
} from '@bufbuild/protobuf';
import { Refused, methodName, type Backend, type BackendState, type CallOptions } from '../../../storage/backend';
import {
  ContentChangesSchema,
  DocumentSchema,
  type ContentChanges,
  type Document,
} from '../../../storage/gen/adp/storage/v1/content_pb';
import { EventSchema, type Event } from '../../../storage/gen/adp/storage/v1/envelope_pb';
import { HistorySnapshotSchema } from '../../../storage/gen/adp/storage/v1/history_pb';
import { BYTES } from '../../../storage/collaborate/protocol';
import { bytesOf } from '../../../platform/texts/base64';
import { CheckProgress, Severity, StatusSnapshotSchema } from '../../../storage/gen/adp/storage/v1/status_pb';
import type { SharedFindings } from '../../../storage/collaborate/findings';
import type { GuestProject, GuestServer } from './project';
import { present } from '../../../platform/present';
import { knownAs } from '../../../platform/fields';

/* what refuses everything a guest's page may not do */
export const ONLY_DRAWN = 'A shared drawing can only be drawn on.';
/* why a guest that may only look does not change the drawing (FR-031) */
export const ONLY_LOOKED_AT = 'You can look at this document; the host decides who changes it.';
/* what a guest's page may ask: what it reads to draw the drawing, its own layout, the drawing's writes, and Undo */
export const ALLOWED: ReadonlySet<string> = new Set([
  'Agent.Read',
  'Catalogue.Read',
  'Catalogue.ReadIcons',
  'Identity.Read',
  'Identity.SetSettings',
  'Projects.Read',
  'Projects.Open',
  'Solution.Read',
  'Solution.Expand',
  'Solution.Collapse',
  'Solution.Reveal',
  'Solution.Find',
  'Levels.Read',
  'Levels.SetView',
  'Content.Read',
  'Content.ReadBeside',
  'Content.Write',
  'Content.WriteSeveral',
  'Git.Read',
  'History.Read',
  'History.Undo',
  'History.Redo',
  'Status.Read',
  'Tools.Call',
  'Workbench.Read',
  'Workbench.Write',
]);
/* the calls the host answers, since what they read is on its computer alone */
export const HOST_ANSWERS: ReadonlySet<string> = new Set(['Content.ReadBeside', 'Tools.Call']);
/* what such a call asks */
export interface HostAsked {
  readonly itemId?: string;
  readonly tool?: string;
  readonly name?: string;
  readonly arguments?: string;
  readonly path?: string;
}
const SEVERITIES = { error: Severity.ERROR, warning: Severity.WARNING, info: Severity.INFO } as const;
const PROGRESS = {
  off: CheckProgress.OFF,
  waiting: CheckProgress.WAITING,
  checking: CheckProgress.CHECKING,
  checked: CheckProgress.CHECKED,
  failed: CheckProgress.FAILED,
} as const;
/* the call the host's changes are told under: no page made it */
const HOST = 'host';

/** The service and the method of a call, as Content.Write. */
export const nameOf = (method: { parent: { typeName: string }; name: string }): string =>
  present(methodName(method).split('.').at(-1), "methodName(method).split('.').at(-1)").replace('/', '.');

/* What every guest's backend shares: the calls to the host, the events it tells, and whether the guest may only
   look. */
export abstract class GuestWire implements Backend {
  readonly name = 'guest';
  /* whether this guest may only look, as the host last said (FR-031) */
  protected looking = false;
  private readonly watchers = new Set<(event: Event) => void>();
  private unwatch: (() => void) | undefined;
  /* the changes of the documents are numbered here: the program's, and the ones this says itself */
  private contentRevision = 0;
  private historyRevision = 1;
  /* what the host's checks found in what is shared, as the host last said it */
  private found: SharedFindings = { findings: [], checks: [] };
  private statusRevision = 1;

  protected readonly server: GuestServer;
  protected readonly project: GuestProject;

  constructor(server: GuestServer, project: GuestProject) {
    this.server = server;
    this.project = project;
  }

  get projectId(): string {
    return this.project.id;
  }
  /** settles once the project is there */
  get ready(): Promise<void> {
    return this.project.ready;
  }

  async call<I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
    options?: CallOptions,
  ): Promise<MessageShape<O>> {
    await this.project.ready;
    const name = nameOf(method);
    if (name === 'History.Read') {
      return create(method.output, knownAs<MessageInitShape<O> & object>(this.history()));
    }
    if (name === 'Status.Read') {
      return create(method.output, this.status() as MessageInitShape<O>);
    }
    const answer = await this.answer(name, method, request, options);
    /* a guest's settings are its browser's own: the worker keeps none of them, and is gone with the page */
    if (name === 'Identity.Read') {
      (answer as { settings?: unknown }).settings = undefined;
    }
    return name === 'Content.Read' ? knownAs<MessageShape<O>>(this.marked(knownAs(answer))) : answer;
  }
  /* what a call is answered with, where it is not refused */
  protected abstract answer<I extends DescMessage, O extends DescMessage>(
    name: string,
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
    options?: CallOptions,
  ): Promise<MessageShape<O>>;
  /* asks the host for what an item shows and does not hold: a call of a tool that guests may look at, or the bytes of a
     file its document names (GuestCollaboration.ask) */
  protected abstract askHost(name: string, args: string, itemId: string): Promise<string>;
  /* The answer of the host, where a call is one it answers: this page's own program has neither the files nor the
     repository a tool of the item reads. */
  protected async fromHost<O extends DescMessage>(name: string, output: O, asked: HostAsked): Promise<MessageShape<O>> {
    const id = asked.itemId ?? '';
    const said = (question: string, args: string): Promise<string> =>
      this.askHost(question, args, id).catch((error: unknown) => {
        throw new Refused('read-only', error instanceof Error ? error.message : String(error));
      });
    if (name === 'Content.ReadBeside') {
      const bytes = bytesOf(await said(BYTES, JSON.stringify({ path: asked.path })));
      return create(output, knownAs<MessageInitShape<O> & object>({ bytes }));
    }
    const answer = await said(`${asked.tool ?? ''}/${asked.name ?? ''}`, asked.arguments ?? '');
    return create(output, knownAs<MessageInitShape<O> & object>({ answer }));
  }
  /* the program's answer */
  protected asked<I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
    options?: CallOptions,
  ): Promise<MessageShape<O>> {
    return this.server.backend.call(method, request, options);
  }

  watch(listener: (event: Event) => void): () => void {
    this.watchers.add(listener);
    this.unwatch ??= this.server.backend.watch(event => {
      this.heard(event);
    });
    return () => void this.watchers.delete(listener);
  }
  /* what the program tells: the history of the project is not the guest's, and a document a guest only looks at is
     told as not written */
  private heard(event: Event): void {
    if (event.projectId !== this.project.id || !this.project.id) {
      this.tell(event);
      return;
    }
    /* what the program in the worker finds in its own copy is not told either: the host's checks saw the whole */
    if (event.store === 'History' || event.store === 'Status') {
      return;
    }
    if (event.store !== 'Content') {
      this.tell(event);
      return;
    }
    const changes = fromBinary(ContentChangesSchema, event.changes);
    changes.written = changes.written.map(doc => this.marked(doc));
    this.tellContent(changes, event.cause, event.user);
  }
  private tell(event: Event): void {
    for (const watcher of [...this.watchers]) {
      watcher(event);
    }
  }
  private tellContent(
    changes: MessageInitShape<typeof ContentChangesSchema> | ContentChanges,
    cause = HOST,
    user = '',
  ) {
    this.tell(
      create(EventSchema, {
        store: 'Content',
        projectId: this.project.id,
        revision: ++this.contentRevision,
        cause,
        user,
        changes: toBinary(ContentChangesSchema, create(ContentChangesSchema, changes)),
      }),
    );
  }
  /* documents that read differently now, as when the host gave this guest another access */
  protected stale(ids: readonly string[] | 'all'): void {
    this.tellContent(ids === 'all' ? { allStale: true } : { stale: [...ids] });
  }

  /* whether a document is one the guest draws on */
  protected abstract shared(itemId: string): boolean;
  /* whether this guest only looks at a document: at every one, or at one that nobody but the host changes */
  protected looksAt(_itemId: string): boolean {
    return this.looking;
  }
  /* a document as this guest is shown it: one it only looks at is not written */
  private marked(doc: Document): Document {
    if (!this.looksAt(doc.itemId) || !this.shared(doc.itemId)) {
      return doc;
    }
    const told = clone(DocumentSchema, doc);
    told.readOnly = true;
    told.editable = false;
    told.notWritten = ONLY_LOOKED_AT;
    /* a document is said to be not written only where it was read in a version */
    told.version ||= `shared-${told.revision}`;
    return told;
  }

  /* the labels of this guest's own Undo and Redo, as the host says them */
  protected abstract labels(): { undo: string; redo: string };
  protected tellHistory(): void {
    this.historyRevision++;
    this.tell(
      create(EventSchema, {
        store: 'History',
        projectId: this.project.id,
        revision: this.historyRevision,
        cause: HOST,
        user: '',
        changes: toBinary(HistorySnapshotSchema, create(HistorySnapshotSchema, this.history())),
      }),
    );
  }
  private history() {
    const { undo, redo } = this.labels();
    return { revision: this.historyRevision, entries: [], undoLabel: undo, redoLabel: redo };
  }

  /** What the host's checks found in what is shared now, which the page lists as the host's does. */
  findings(found: SharedFindings): void {
    this.found = found;
    void this.ready.then(() => {
      this.statusRevision++;
      this.tell(
        create(EventSchema, {
          store: 'Status',
          projectId: this.project.id,
          revision: this.statusRevision,
          cause: HOST,
          user: '',
          changes: toBinary(StatusSnapshotSchema, create(StatusSnapshotSchema, this.status())),
        }),
      );
    });
  }
  private status(): MessageInitShape<typeof StatusSnapshotSchema> {
    return {
      revision: this.statusRevision,
      problems: this.found.findings.map(({ item, severity, message, file, line, column, code, by }) => ({
        itemId: item,
        severity: SEVERITIES[severity],
        message,
        paths: file ? [file] : [],
        ...(line ? { line, column: column ?? 1 } : {}),
        ...(code ? { toolCode: code } : {}),
        ...(by ? { foundBy: by } : {}),
      })),
      checks: this.found.checks.map(({ item, state, ...counted }) => ({
        itemId: item,
        progress: PROGRESS[state],
        ...counted,
      })),
    };
  }

  get state(): BackendState {
    return this.server.backend.state;
  }
  onState(listener: (state: BackendState) => void): () => void {
    return this.server.backend.onState(listener);
  }
  /** Forgets what was shared: nothing of it stays in the page once the guest left (FR-013). */
  forget(): void {
    void this.project.forget().finally(() => {
      this.close();
    });
  }
  close(): void {
    this.unwatch?.();
    this.unwatch = undefined;
    this.server.backend.close();
  }
}
