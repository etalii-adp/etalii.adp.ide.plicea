/* The clone backend (etalii.adp spec 105, T021, research R2): the storage of the online version is the program's own service,
   run in a worker of the page on a real clone of Plicea's repository that the browser keeps. Every call goes over the
   wire's envelopes as it does to the program on a computer, through a MessagePort instead of a WebSocket. What the
   worker says of the clone (preparing, ready, working from what is kept, failed and why) the backend holds, so that a
   page can say it, and it can ask the worker to try again or to start over. */
import {
  fromBinary,
  toBinary,
  type DescMessage,
  type DescMethodUnary,
  type MessageInitShape,
  type MessageShape,
} from '@bufbuild/protobuf';
import { Refused, Unreachable, type CallOptions } from '../../../storage/backend';
import { Identity } from '../../../storage/gen/adp/storage/v1/identity_pb';
import type { Event } from '../../../storage/gen/adp/storage/v1/envelope_pb';
import { Projects, ProjectsSnapshotSchema } from '../../../storage/gen/adp/storage/v1/projects_pb';
import { session } from '../../../storage/local/session-kept';
import { visit } from '../../../storage/local';
import { listed } from '../../example/gen/projects';
import { OTHERS } from '../../example/others';
import { Wire, type WireOptions } from '../wire/client';
import type { Socket } from '../wire/socket';
import { CLONE_FAILED, portSocket, type CloneState, type PortSocket } from './port-socket';
export type { CloneState } from './port-socket';
import { lendWorkers } from './lending';
import { workerPort } from './tabs';
import type { ToolSent } from '../../../loader/sent';
import { present } from '../../../platform/present';
import { knownAs } from '../../../platform/fields';

/* what the build of the published website writes in (research R9); a build that names none leaves them out */
declare const PLICEA_COMMIT: string | undefined;
declare const PLICEA_RELAY: string | undefined;

/* the other projects of the example workspace, right after the project that opens, as the online version in the page lists
   them, where a list of the projects has them not */
function withOthers(snapshot: { projects: Array<{ id: string; name: string }> }): void {
  const named = new Set(snapshot.projects.map(project => project.name));
  const after = snapshot.projects.findIndex(project => project.name === listed.opens) + 1;
  snapshot.projects.splice(
    after,
    0,
    ...[...OTHERS.values()].filter(other => !named.has(other.name)).map(other => ({ ...other })),
  );
}

/** The version the page was published from, and the relay: a test names them in the address. */
export function published(): { commit: string; relay: string } {
  const asked = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search);
  for (const key of ['git-relay', 'git-commit'] as const) {
    const given = asked.get(key);
    if (given !== null) {
      visit.set(key, given);
    }
  }
  return {
    commit: visit.get('git-commit') || (typeof PLICEA_COMMIT === 'undefined' ? '' : PLICEA_COMMIT),
    relay: visit.get('git-relay') || (typeof PLICEA_RELAY === 'undefined' ? '' : PLICEA_RELAY),
  };
}

/* the arguments of the wire over the worker: each connection is a port of its own, asked for over the control port,
   and the token of the sign-in is the one the worker opened it with */
function wireOver(
  control: MessagePort,
  options: Partial<WireOptions>,
  portal: Portal,
  name: string,
  asPerson: boolean,
  around: Around | undefined,
): [string, () => Socket, Partial<WireOptions>] {
  let socket: PortSocket | undefined;
  const connect = () => {
    const { port1, port2 } = new MessageChannel();
    control.postMessage({ connect: port2, portal }, [port2]);
    socket = portSocket(port1);
    return around ? around(socket) : socket;
  };
  /* the user portal signs in over the connection, and keeps its sign-in as the program's pages do (amendment 1); the
     administration portal is signed in by the worker */
  /* on the examples the worker signs every connection in as the examples' person, until somebody signs out in this
     tab: from then on the sign-in is the page's own, as on a computer */
  const own = portal === 'admin' || (asPerson && !visit.get(SIGNED_OUT)) ? () => socket?.session ?? '' : session.get;
  return [name, connect, { session: own, ...options }];
}
/* how long a page waits before each time it loads again by itself where its worker did not start, in ms; after that it is
   the person's to try */
const START_AGAIN: readonly number[] = [5000, 15_000, 30_000, 60_000];
/* done once this page is to load again for that; nothing where it did so often enough, or the browser keeps no count */
function startsAgain(): Promise<void> | undefined {
  const times = Number(visit.get('started-again')) || 0;
  const wait = START_AGAIN[times];
  if (wait === undefined) {
    return undefined;
  }
  visit.set('started-again', String(times + 1));
  return visit.get('started-again') === String(times + 1) ? new Promise(done => setTimeout(done, wait)) : undefined;
}
/* what a tab keeps once somebody signed out of the examples in it */
const SIGNED_OUT = 'signed-out';

/** What stands between the page and a connection to the worker: the loopback backend's faults. */
export type Around = (socket: Socket) => Socket;

/* The backend of the online version, whose program runs in a worker that first clones the example, and says how far
   that is. */
export class CloneWire extends Wire {
  private said: CloneState = { state: 'preparing' };
  /* where the worker did not start: when this page loads again for it */
  private starts: Promise<void> | undefined;
  /** whether the worker is this page's own and gone with it: a sign-in it took is not known to the next page's */
  forgets = false;
  private readonly cloneListeners = new Set<(state: CloneState) => void>();
  private readonly control: MessagePort;
  private readonly portal: Portal;
  private readonly asPerson: boolean;
  /* whether the other projects of the example workspace are listed beside the one that opens */
  private readonly others: boolean;

  constructor(
    control: MessagePort,
    options: Partial<WireOptions> = {},
    portal: Portal = 'user',
    name = 'clone',
    asPerson = false,
    others = true,
    /* what a connection to the worker is put in, where something stands between the page and the worker */
    around?: Around,
  ) {
    super(...wireOver(control, options, portal, name, asPerson, around));
    this.control = control;
    this.portal = portal;
    this.asPerson = asPerson;
    this.others = others;

    lendWorkers(control);
    this.onState(state => {
      if (state === 'ready') {
        visit.set('started-again', '');
      }
    });
    control.addEventListener('message', (event: MessageEvent) => {
      const data = event.data as CloneState | { newer: true } | { working: boolean } | undefined;
      /* the worker works on its files, or left them alone: said at the page's root, where a test reads it */
      if (data && typeof data === 'object' && 'working' in data) {
        if (typeof document !== 'undefined') {
          document.documentElement.toggleAttribute('data-storage-working', data.working);
        }
        return;
      }
      /* a worker of a newer published version waits: this page loads again, and so becomes of that version */
      if (data && typeof data === 'object' && 'newer' in data) {
        if (typeof location !== 'undefined') {
          location.reload();
        }
        return;
      }
      if (!data || typeof data !== 'object' || !('state' in data)) {
        return;
      }
      this.said = data;
      /* nobody will answer: what waits for an answer is told so at once */
      if (data.state === 'failed' && data.gone) {
        this.starts ??= startsAgain();
        this.close();
      }
      for (const listener of this.cloneListeners) {
        listener(data);
      }
    });
  }
  /* The other projects of the example workspace are listed beside the one that opens from the clone, as the online version
     in the page lists them, and say, when one is opened, that only that one is there (Peter, 2026-12-07). */
  override async call<I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
    options?: CallOptions,
  ): Promise<MessageShape<O>> {
    if (this.portal === 'admin') {
      return super.call(method, request, options);
    }
    if (this.asPerson && method === (Identity.method.signOut as unknown)) {
      visit.set(SIGNED_OUT, '1');
    }
    const asked = (request as { projectId?: string }).projectId;
    if (this.others && method === (Projects.method.open as unknown) && asked && OTHERS.has(asked)) {
      throw new Refused('unavailable', listed.closed.replace('{{name}}', listed.opens));
    }
    if (this.said.state === 'failed' && this.said.gone) {
      throw new Unreachable(this.said.reason, this.starts);
    }
    const answer = await super.call(method, request, options).catch((error: unknown) => {
      /* the worker could not reach the repository and keeps no clone: the page says why (FR-025, FR-027) */
      if (error instanceof Unreachable && this.said.state === 'failed') {
        throw new Unreachable(this.said.reason, this.back());
      }
      if (error instanceof Refused && error.code === CLONE_FAILED) {
        throw new Unreachable(error.message, this.back());
      }
      throw error;
    });
    /* somebody who signs in again where the worker is gone with the page is the examples' person from the next page
       on, as before they signed out: a sign-in of their own would be unknown to that page's worker */
    if (this.asPerson && this.forgets && method === (Identity.method.signIn as unknown)) {
      visit.set(SIGNED_OUT, '');
    }
    /* the list of the projects, as it is read and as a change of it answers */
    if (this.others && method.output.typeName === ProjectsSnapshotSchema.typeName) {
      withOthers(knownAs(answer));
    }
    return answer;
  }
  /* and so does the list a change of it tells */
  override watch(listener: (event: Event) => void): () => void {
    return super.watch(event => {
      if (!this.others || event.store !== 'Projects') {
        listener(event);
        return;
      }
      const told = fromBinary(ProjectsSnapshotSchema, event.changes);
      withOthers(told);
      listener({ ...event, changes: toBinary(ProjectsSnapshotSchema, told) });
    });
  }
  /* once the clone is there after all, where the worker goes on asking for it */
  private back(): Promise<void> | undefined {
    const { said } = this;
    if (said.state === 'failed' && said.gone) {
      return this.starts;
    }
    if (said.state !== 'failed' || !said.asks) {
      return undefined;
    }
    return new Promise(done => {
      const stop = this.onClone(state => {
        if (state.state === 'ready') {
          stop();
          done();
        }
      });
    });
  }
  /** what the worker last said of the clone */
  get clone(): CloneState {
    return this.said;
  }
  /* what the page says beside the state of the storage (backend.ts) */
  get notice(): string {
    const said = this.said;
    if (said.state === 'ready') {
      return said.record.differs ? DIFFERS : '';
    }
    if (said.state === 'kept') {
      return `${said.reason} The online version works from what this browser keeps.${said.record.differs ? ' ' + DIFFERS : ''}`;
    }
    return '';
  }
  onNotice(listener: () => void): () => void {
    return this.onClone(() => {
      listener();
    });
  }
  onClone(listener: (state: CloneState) => void): () => void {
    this.cloneListeners.add(listener);
    return () => this.cloneListeners.delete(listener);
  }
  /** asks the worker to reach the repository again (FR-025, "Try again") */
  again(): void {
    this.control.postMessage({ again: true });
  }
  /** asks the worker to drop the clone and the visitor's work in it, and clone again (FR-021); settles once the worker
      says how that went */
  startOver(): Promise<void> {
    return new Promise(settled => {
      const stop = this.onClone(state => {
        if (state.state === 'preparing') {
          return;
        }
        stop();
        settled();
      });
      this.control.postMessage({ startOver: true });
    });
  }
}

/** What the page says where a file stayed the visitor's though a newer published version changed it too (FR-022). */
export const DIFFERS =
  'Something you changed here was also changed in the newest published version, and yours was kept. File › Start Over takes the published version.';

/* a first clone takes longer than a call: the page waits for it rather than counting the storage as offline */
const CLONING: Partial<WireOptions> = { limitMs: 120_000, retryMs: [500, 1000, 2000, 4000, 8000] };

/** The portal a connection is to: the user portal, or the administration portal (etalii.adp spec 105, T028). */
export type Portal = 'user' | 'admin';

/** The backend of the online version on a clone, of one of its portals; `worker` is the address of the worker's script. */
export function clone(portal: Portal = 'user', worker = '../worker/main.js'): CloneWire {
  const { commit, relay } = published();
  const url = new URL(worker, typeof location === 'undefined' ? 'http://localhost/' : location.href);
  url.searchParams.set('commit', commit);
  url.searchParams.set('relay', relay);
  return new CloneWire(workerPort(url.href), CLONING, portal);
}

/** The files a page writes into a worker that started on nothing, and reads back from it, over its control port
    (src/core/client/worker/online.ts): what the guest of a shared view holds (etalii.adp spec 109, research R10). */
export function filesOver(control: MessagePort): {
  files: (changes: ReadonlyArray<readonly [path: string, text: string | null]>) => Promise<string>;
  read: (paths: readonly string[]) => Promise<Array<string | null>>;
} {
  interface Answer {
    filed?: number;
    read?: number;
    folder?: string;
    texts?: Array<string | null>;
    error?: string;
  }
  let last = 0;
  const waiting = new Map<number, { done: (answer: Answer) => void; failed: (error: Error) => void }>();
  control.addEventListener('message', (event: MessageEvent) => {
    const answer = event.data as Answer | undefined;
    const id = answer && typeof answer === 'object' ? (answer.filed ?? answer.read) : undefined;
    const asked = id === undefined ? undefined : waiting.get(id);
    if (!asked) {
      return;
    }
    waiting.delete(present(id, 'id'));
    if (present(answer, 'answer').error) {
      asked.failed(new Error(present(answer, 'answer').error));
    } else {
      asked.done(present(answer, 'answer'));
    }
  });
  const ask = (word: (id: number) => object): Promise<Answer> =>
    new Promise((done, failed) => {
      const id = ++last;
      waiting.set(id, { done, failed });
      control.postMessage(word(id));
    });
  return {
    files: async changes => (await ask(id => ({ files: changes, id }))).folder ?? '',
    read: async paths => (await ask(id => ({ read: paths, id }))).texts ?? [],
  };
}

/** The worker of a guest's page: one of the page's own that started on nothing and keeps its files in memory, whose
    person is the guest. It runs the tools of the host that the person agreed to beside its own. */
export function guestServer(
  tools: readonly ToolSent[] = [],
  worker = '../worker/main.js',
): {
  backend: CloneWire;
  files: (changes: ReadonlyArray<readonly [path: string, text: string | null]>) => Promise<string>;
  read: (paths: readonly string[]) => Promise<Array<string | null>>;
} {
  const url = new URL(worker, typeof location === 'undefined' ? 'http://localhost/' : location.href);
  url.searchParams.set('start', 'nothing');
  url.searchParams.set('keep', 'memory');
  url.searchParams.set('person', 'Guest');
  const control = workerPort(url.href, true, tools);
  return { backend: new CloneWire(control, CLONING, 'user', 'guest', true, false), ...filesOver(control) };
}

/** What a worker starts on, and where it keeps its files (etalii.adp spec 109, contracts/backends.md). */
export type Start = 'examples' | 'nothing';
export type Keep = 'memory' | `database:${string}`;

/** A backend whose server is the worker, started on the examples or on nothing: `name` is the name the visit asked
    for it by. One that keeps its files in memory is this page's own, and is gone with the page. */
export function served(
  name: string,
  start: Start,
  keep: Keep,
  portal: Portal = 'user',
  worker = '../worker/main.js',
  around?: Around,
): CloneWire {
  const url = new URL(worker, typeof location === 'undefined' ? 'http://localhost/' : location.href);
  url.searchParams.set('start', start);
  url.searchParams.set('keep', keep);
  const wire = new CloneWire(workerPort(url.href, keep === 'memory'), CLONING, portal, name, true, false, around);
  wire.forgets = keep === 'memory';
  return wire;
}
