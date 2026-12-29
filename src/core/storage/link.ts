/* What the stores share: one way to a backend. It gives every call an id, knows which changes this page caused itself,
   hands each change to the store it belongs to, and says when the page is waiting and when the storage cannot be
   reached. */
import { ignored } from '../log';
import {
  fromBinary,
  type DescMessage,
  type DescMethodUnary,
  type MessageInitShape,
  type MessageShape,
} from '@bufbuild/protobuf';
import { Refused, type Backend, type BackendState } from './backend';
import type { Event } from './gen/adp/storage/v1/envelope_pb';
import { newCallId } from './ids';
import { Listeners } from './listeners';
import { session } from './local/session-kept';

/* after this long without an answer the page says it is waiting */
const WAITING_MS = 350;

/* a request of a call on one project, without the project: the store that asks is of one project and names it once */
type Rest<T> = T extends unknown ? Omit<T, 'projectId'> : never;
export type ProjectCall = <I extends DescMessage, O extends DescMessage>(
  method: DescMethodUnary<I, O>,
  request?: Rest<MessageInitShape<I>>,
  id?: string,
) => Promise<MessageShape<O>>;

/* The link of the stores to a backend: it hands each store its events, and tells which store changed. */
export class Link {
  private readonly own = new Set<string>();
  private readonly stores = new Map<string, (event: Event) => void>();
  private readonly foreign = new Listeners();
  /* told of each store whose change was taken, the page's own as well, by the store's name */
  private readonly applied = new Listeners<[string]>();
  private readonly waits = new Listeners<[waiting: boolean]>();
  private readonly resyncs = new Set<() => Promise<void>>();
  private readonly quiet = new Set<string>();
  private pending = 0;
  private isWaiting = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private told = false;
  private wasDown = false;
  /* what a store still reads because of a change it was told of */
  private readonly work = new Set<Promise<unknown>>();
  private later = false;

  readonly backend: Backend;

  constructor(backend: Backend) {
    this.backend = backend;

    backend.watch(event => {
      this.route(event);
    });
    /* what was missed while the storage could not be reached is read again when it is back */
    backend.onState(state => {
      if (state !== 'ready') {
        this.wasDown = true;
        return;
      }
      if (!this.wasDown) {
        return;
      }
      this.wasDown = false;
      void Promise.all([...this.resyncs].map(read => read().catch(ignored('storage/link'))))
        .then(() => this.idle())
        .then(() => {
          this.tell();
        });
    });
  }

  /* A call is answered once the stores have read what its changes made them read, so whoever waited for it finds
     every store as it is after it. A call a store makes for that reading itself does not wait for the others. */
  async call<I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
    id = newCallId(),
    reading = false,
    limitMs?: number,
  ): Promise<MessageShape<O>> {
    this.own.add(id);
    this.count(1);
    try {
      const answer = await this.backend.call(method, request, limitMs ? { id, limitMs } : { id });
      if (!reading) {
        await this.idle();
      }
      this.answered(method.parent.name);
      return answer;
    } catch (error) {
      /* the storage has accounts and nobody is signed in over this connection: the page shows the sign-in page */
      if (error instanceof Refused && error.code === 'signed-out') {
        session.end();
      }
      throw error;
    } finally {
      this.own.delete(id);
      this.count(-1);
    }
  }

  /* A call of a store was answered: what the store keeps of the answer is in it once the code that waited for the
     answer ran, so the page is told a moment later, once for every store that was answered by then. A store's own
     reads that come with no event, such as the next commits of a log, are told so as well. */
  private readonly answeredOf = new Set<string>();
  private answered(store: string): void {
    if (!this.answeredOf.size) {
      setTimeout(() => {
        const stores = [...this.answeredOf];
        this.answeredOf.clear();
        for (const one of stores) {
          this.applied.tell(one);
        }
      }, 0);
    }
    this.answeredOf.add(store);
  }

  /* the calls of one project: each is handed the project with what it asks; limitMs is how long one may take, where
     that is longer than a call takes otherwise */
  of(projectId: string, reading = false, limitMs?: number): ProjectCall {
    return (method, request, id) => {
      const whole: object = { ...request, projectId };
      return this.call(method, whole as never, id, reading, limitMs);
    };
  }
  /* something a store reads because of what it was told; a call that is under way is answered after it */
  busy(work: Promise<unknown>): void {
    const done: Promise<unknown> = work.catch(ignored('storage/link')).finally(() => this.work.delete(done));
    this.work.add(done);
  }
  /* once no store reads anything any more */
  async idle(): Promise<void> {
    while (this.work.size) {
      await Promise.all([...this.work]);
    }
  }

  /* A store that is told of as a whole. It reads its snapshot, and takes one the storage tells of when that is newer
     than the one it has. What is handed back reads the snapshot again. */
  snapshots<S extends DescMessage>(
    store: string,
    projectId: string,
    schema: S,
    read: () => Promise<MessageShape<S> & { revision: number }>,
    take: (snapshot: MessageShape<S>, told: boolean) => void,
    ownPart = false,
  ): () => Promise<void> {
    type Snapshot = MessageShape<S> & { revision: number };
    let revision = 0;
    /* told is whether the storage told of it, or it was read again after a break: not when the store asked itself */
    const taken = (snapshot: Snapshot, told: boolean): void => {
      revision = snapshot.revision;
      take(snapshot, told);
      this.applied.tell(store);
    };
    this.listen(
      store,
      projectId,
      event => {
        if (event.revision > revision) {
          taken(fromBinary(schema, event.changes) as Snapshot, true);
        }
      },
      async () => {
        taken(await read(), true);
      },
      ownPart,
    );
    return async () => {
      taken(await read(), false);
    };
  }

  /* a store takes the changes of one store of the contract, of one project or of none; a store that tells the one part
     that shows it itself says so, and the page as a whole is not told of its changes */
  listen(
    store: string,
    projectId: string,
    apply: (event: Event) => void,
    reread: () => Promise<void>,
    ownPart = false,
  ): void {
    this.stores.set(store + '/' + projectId, apply);
    this.resyncs.add(reread);
    if (ownPart) {
      this.quiet.add(store);
    }
  }
  /* told once after changes this page did not cause: another window, another user, or a connection that was away */
  onForeign(listener: () => void): () => void {
    return this.foreign.add(listener);
  }
  /* told of each change a store took, by the store's name: what a part of the page read of that store changed */
  onApplied(listener: (store: string) => void): () => void {
    return this.applied.add(listener);
  }
  /* A store took what it read later than the answer it read it with, as a document whose tool's form came to the page
     after it (etalii.adp spec 116, part I): the page is told as it is of an answer. */
  took(store: string): void {
    this.answered(store);
  }
  /* tells the page of a change it did not ask for and has to draw */
  tell(): void {
    if (this.told) {
      return;
    }
    this.told = true;
    queueMicrotask(() => {
      this.told = false;
      this.foreign.tell();
    });
  }
  /* whether an answer takes long enough to say so: what is shown later than that began, asks it here */
  get waiting(): boolean {
    return this.isWaiting;
  }
  onWaiting(listener: (waiting: boolean) => void): () => void {
    return this.waits.add(listener);
  }
  get state(): BackendState {
    return this.backend.state;
  }
  onState(listener: (state: BackendState) => void): () => void {
    return this.backend.onState(listener);
  }
  get notice(): string {
    return this.backend.notice ?? '';
  }
  onNotice(listener: () => void): () => void {
    return this.backend.onNotice?.(listener) ?? (() => undefined);
  }
  get canStartOver(): boolean {
    return !!this.backend.startOver;
  }
  startOver(): Promise<void> {
    return this.backend.startOver?.() ?? Promise.resolve();
  }

  private route(event: Event): void {
    const apply = this.stores.get(event.store + '/' + event.projectId);
    if (!apply) {
      return;
    }
    apply(event);
    this.applied.tell(event.store);
    if (this.own.has(event.cause) || this.quiet.has(event.store)) {
      return;
    }
    /* the page is told once the stores have read what the change made them read */
    if (!this.work.size) {
      this.tell();
    } else if (!this.later) {
      this.later = true;
      void this.idle().then(() => {
        this.later = false;
        this.tell();
      });
    }
  }
  private count(by: number): void {
    this.pending += by;
    if (this.pending && !this.timer && !this.isWaiting) {
      this.timer = setTimeout(() => {
        this.timer = undefined;
        if (this.pending) {
          this.setWaiting(true);
        }
      }, WAITING_MS);
    }
    if (!this.pending) {
      clearTimeout(this.timer);
      this.timer = undefined;
      this.setWaiting(false);
    }
  }
  private setWaiting(on: boolean): void {
    if (on === this.isWaiting) {
      return;
    }
    this.isWaiting = on;
    this.waits.tell(on);
  }
}
