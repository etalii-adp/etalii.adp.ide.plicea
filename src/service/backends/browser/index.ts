/* A backend in this page that keeps what changes in the browser's IndexedDB, so a project is as it was left after a
   reload, and that tells the other tabs of this browser. One write of a whole project per command keeps a command all
   or nothing; a lock over the tabs lets one of them write at a time, and a tab first takes in what another one
   wrote. */
import { ignored } from '../../../log';
import type { DescMessage, DescMethodUnary, MessageInitShape, MessageShape } from '@bufbuild/protobuf';
import { readsOnly, type CallOptions } from '../../../storage/backend';
import { InPage } from '../common/in-page';
import { adoptAgent } from '../common/server/agent';
import type { World } from '../common/server/core';
import { tellProjects } from '../common/server/create';
import { putBack } from '../common/server/history';
import { makeWorld } from '../common/server';
import { sealHistory } from '../common/server/project';
import type { Seed } from '../common/server/seed';

const DATABASE = 'plicea';
const TABLE = 'projects';
const LOCK = 'plicea-write';
const CHANNEL = 'plicea';
/* the database the projects were kept in before Plicea was named */
const FORMER_DATABASE = 'adp-hosted';

/* A project as it is kept: its encoded state, a stamp that changes when the project changed, and one that changes when
   the conversations with the agent did. A window's own state is written under the stamps that are there, so no other
   tab takes it for a change. */
interface Kept {
  bytes: Uint8Array;
  stamp: string;
  talk?: string;
}
/* the stamps of a project as this tab last wrote or took it in */
interface Marks {
  stamp: string;
  talk: string;
}
/* what a call changed of a project */
interface Change {
  id: string;
  project: boolean;
  talk: boolean;
}
const fresh = (): string => `${Date.now()}-${Math.random()}`;
const marksOf = (kept: Kept): Marks => ({ stamp: kept.stamp, talk: kept.talk ?? '' });

const asked = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((done, fail) => {
    request.onsuccess = () => done(request.result);
    request.onerror = () => fail(request.error);
  });
/* the database of the projects; the one that is made in a browser that kept them under the former name takes them in */
async function openDatabase(): Promise<IDBDatabase> {
  let made = false;
  const request = indexedDB.open(DATABASE, 1);
  request.onupgradeneeded = () => {
    made = true;
    request.result.createObjectStore(TABLE);
  };
  const database = await asked(request);
  if (made) await moveFormer(database);
  return database;
}
/* The projects kept under the former name, moved into the database once it is made, which then is removed. A browser
   that kept none has no such database, and none is made: its making is stopped. */
async function moveFormer(database: IDBDatabase): Promise<void> {
  const request = indexedDB.open(FORMER_DATABASE);
  request.onupgradeneeded = () => request.transaction?.abort();
  let former: IDBDatabase;
  try {
    former = await asked(request);
  } catch {
    return;
  }
  try {
    if (!former.objectStoreNames.contains(TABLE)) return;
    const from = table(former, 'readonly');
    const [keys, values] = await Promise.all([asked(from.getAllKeys()), asked(from.getAll())]);
    const into = database.transaction(TABLE, 'readwrite');
    keys.forEach((key, at) => into.objectStore(TABLE).put(values[at], key));
    await new Promise<void>((done, fail) => {
      into.oncomplete = () => done();
      into.onerror = () => fail(into.error);
      into.onabort = () => fail(into.error);
    });
  } catch {
    /* what could not be moved stays where it was */
    return;
  } finally {
    former.close();
  }
  indexedDB.deleteDatabase(FORMER_DATABASE);
}
const table = (database: IDBDatabase, mode: IDBTransactionMode): IDBObjectStore =>
  database.transaction(TABLE, mode).objectStore(TABLE);

class Browser extends InPage {
  private readonly marks = new Map<string, Marks>();
  private readonly waiting: Change[] = [];
  /* the projects that are gone with their workspace since the last call was kept */
  private readonly gone: string[] = [];
  private readonly channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
  /* the writes of this tab, one after the other, where the browser has no lock over the tabs */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    world: World,
    private readonly database: IDBDatabase,
    private readonly prefix: string,
    marks: Iterable<[string, Marks]>,
  ) {
    super('browser', world);
    for (const [id, mark] of marks) this.marks.set(id, mark);
    world.server.applied = (ids, quiet, talked) => {
      this.waiting.push(
        ...ids.map(id => ({ id, project: true, talk: false })),
        ...talked.map(id => ({ id, project: false, talk: true })),
        ...quiet.map(id => ({ id, project: false, talk: false })),
      );
    };
    /* what happens outside a call is kept as a call's changes are: alone, and after what another tab wrote was taken
       in */
    world.unmade = id => this.gone.push(id);
    world.server.later = run => {
      void this.alone(async () => {
        await this.catchUp();
        try {
          run();
        } finally {
          world.server.settle();
          await this.keep();
        }
      });
    };
    if (this.channel)
      this.channel.onmessage = () => {
        void this.catchUp();
      };
  }

  override async call<I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
    options?: CallOptions,
  ): Promise<MessageShape<O>> {
    if (readsOnly(method)) return super.call(method, request, options);
    return this.alone(async () => {
      await this.catchUp();
      try {
        return await super.call(method, request, options);
      } finally {
        await this.keep();
      }
    });
  }
  override close(): void {
    this.channel?.close();
    this.database.close();
  }

  private alone<T>(run: () => Promise<T>): Promise<T> {
    if (typeof navigator !== 'undefined' && navigator.locks) return navigator.locks.request(LOCK, run) as Promise<T>;
    const next = this.queue.then(run, run);
    this.queue = next.catch(ignored('service/backends/browser/index'));
    return next;
  }

  /* writes the projects the last call changed, and tells the other tabs of the changes they show */
  private async keep(): Promise<void> {
    const changed = this.waiting.splice(0);
    if (!changed.length && !this.gone.length) return;
    try {
      const store = table(this.database, 'readwrite');
      for (const id of this.gone.splice(0)) {
        this.marks.delete(id);
        store.delete(this.prefix + id);
      }
      for (const id of new Set(changed.map(change => change.id))) {
        if (!this.world.projects.projects.some(project => project.id === id)) continue;
        const was = this.marks.get(id);
        const mine = changed.filter(change => change.id === id);
        const marks: Marks = {
          stamp: mine.some(change => change.project) ? fresh() : (was?.stamp ?? ''),
          talk: mine.some(change => change.talk) ? fresh() : (was?.talk ?? ''),
        };
        this.marks.set(id, marks);
        store.put({ bytes: this.world.keep(id), ...marks } satisfies Kept, this.prefix + id);
      }
      await new Promise<void>((done, fail) => {
        store.transaction.oncomplete = () => done();
        store.transaction.onerror = () => fail(store.transaction.error);
      });
    } catch {
      /* the browser keeps nothing: the project lasts as long as the page */
    }
    if (changed.some(change => change.project || change.talk)) this.channel?.postMessage('changed');
  }

  /* Takes in what another tab wrote to a project that is open here, and the projects it made, and tells this tab's
     stores. What another tab kept of its own window is no change here, and a conversation with the agent is taken in
     while the project, and what can be taken back in it, stay as they are. */
  private async catchUp(): Promise<void> {
    /* a project another tab made is taken in whole, and listed */
    let keys: string[];
    try {
      keys = (await asked(table(this.database, 'readonly').getAllKeys())) as string[];
    } catch {
      return;
    }
    const open = new Set(this.world.opened());
    const from = { id: '', user: '' };
    let listed = false;
    for (const key of keys) {
      const id = key.slice(this.prefix.length);
      if (!key.startsWith(this.prefix) || open.has(id)) continue;
      let made: Kept | undefined;
      try {
        made = await asked<Kept | undefined>(table(this.database, 'readonly').get(key));
      } catch {
        return;
      }
      if (made && this.world.adopt(id, made.bytes)) {
        this.marks.set(id, marksOf(made));
        listed = true;
      }
    }
    if (listed) {
      tellProjects(this.world, from);
      this.world.server.changed.clear();
      this.world.server.talked.clear();
    }
    for (const id of this.world.opened()) {
      let kept: Kept | undefined;
      try {
        kept = await asked<Kept | undefined>(table(this.database, 'readonly').get(this.prefix + id));
      } catch {
        return;
      }
      if (!kept) continue;
      const theirs = marksOf(kept);
      const mine = this.marks.get(id);
      const project = theirs.stamp !== (mine?.stamp ?? '');
      const talk = theirs.talk !== (mine?.talk ?? '');
      if (!project && !talk) continue;
      this.marks.set(id, theirs);
      let state = this.world.project(id);
      /* nobody caused it here, and what could be taken back here no longer fits */
      if (project) {
        state = putBack(this.world, state, kept.bytes, from);
        sealHistory(this.world, state, from);
      }
      if (talk) adoptAgent(this.world, state, kept.bytes, from);
      /* what was taken in is kept already */
      this.world.server.changed.clear();
      this.world.server.talked.clear();
    }
  }
}

/* the backend, with what was kept of this seed; where the browser has no IndexedDB it keeps nothing and still works */
export async function browserBackend(seed: Seed): Promise<InPage> {
  const prefix = seed.version + '/';
  try {
    const database = await openDatabase();
    const store = table(database, 'readwrite');
    const keys = (await asked(store.getAllKeys())) as string[];
    const kept: [string, Uint8Array][] = [];
    const marks: [string, Marks][] = [];
    for (const key of keys) {
      /* what an older seed left behind is cleared away */
      if (!key.startsWith(prefix)) {
        store.delete(key);
        continue;
      }
      const found = await asked<Kept | undefined>(table(database, 'readonly').get(key));
      if (found) {
        kept.push([key.slice(prefix.length), found.bytes]);
        marks.push([key.slice(prefix.length), marksOf(found)]);
      }
    }
    return new Browser(makeWorld(seed, kept), database, prefix, marks);
  } catch {
    return new InPage('browser', makeWorld(seed));
  }
}
