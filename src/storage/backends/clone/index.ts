/* The clone backend (etalii.adp spec 105, T021, research R2): the storage of the showcase is the program's own service,
   run in a worker of the page on a real clone of Plicea's repository that the browser keeps. Every call goes over the
   wire's envelopes as it does to the program on a computer, through a MessagePort instead of a WebSocket. What the
   worker says of the clone (preparing, ready, working from what is kept, failed and why) the backend holds, so that a
   page can say it, and it can ask the worker to try again or to start over. */
import { visit } from '../../local';
import { Wire, type WireOptions } from '../common/wire/client';
import { portSocket, type PortSocket } from './port-socket';
import { workerPort } from './tabs';

/* what the build of the published website writes in (research R9); a build that names none leaves them out */
declare const PLICEA_COMMIT: string | undefined;
declare const PLICEA_RELAY: string | undefined;

/** Where the clone stands, as the worker says it (src/clone-worker/showcase.ts). */
export type CloneState =
  | { state: 'preparing' }
  | { state: 'ready'; outcome: string; record: { differs?: boolean } }
  | { state: 'kept'; reason: string; record: { differs?: boolean } }
  | { state: 'failed'; reason: string };

/** The version the page was published from, and the relay: a test names them in the address. */
export function published(): { commit: string; relay: string } {
  const asked = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search);
  for (const key of ['git-relay', 'git-commit'] as const) {
    const given = asked.get(key);
    if (given !== null) visit.set(key, given);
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
): [string, () => PortSocket, Partial<WireOptions>] {
  let socket: PortSocket | undefined;
  const connect = () => {
    const { port1, port2 } = new MessageChannel();
    control.postMessage({ connect: port2 }, [port2]);
    return (socket = portSocket(port1));
  };
  return ['clone', connect, { ...options, session: () => socket?.session ?? '' }];
}

export class CloneWire extends Wire {
  private said: CloneState = { state: 'preparing' };
  private readonly cloneListeners = new Set<(state: CloneState) => void>();
  constructor(
    private readonly control: MessagePort,
    options: Partial<WireOptions> = {},
  ) {
    super(...wireOver(control, options));
    control.addEventListener('message', (event: MessageEvent) => {
      const data = event.data as CloneState | undefined;
      if (!data || typeof data !== 'object' || !('state' in data)) return;
      this.said = data;
      for (const listener of this.cloneListeners) listener(data);
    });
  }
  /** what the worker last said of the clone */
  get clone(): CloneState {
    return this.said;
  }
  onClone(listener: (state: CloneState) => void): () => void {
    this.cloneListeners.add(listener);
    return () => this.cloneListeners.delete(listener);
  }
  /** asks the worker to reach the repository again (FR-025, "Try again") */
  again(): void {
    this.control.postMessage({ again: true });
  }
  /** asks the worker to drop the clone and the visitor's work in it, and clone again (FR-021) */
  startOver(): void {
    this.control.postMessage({ startOver: true });
  }
}

/* a first clone takes longer than a call: the page waits for it rather than counting the storage as offline */
const CLONING: Partial<WireOptions> = { limitMs: 120_000, retryMs: [500, 1000, 2000, 4000, 8000] };

/** The backend of the showcase on a clone; `worker` is the address of the worker's script. */
export function clone(worker = '../clone-worker/main.js'): CloneWire {
  const { commit, relay } = published();
  const url = new URL(worker, typeof location === 'undefined' ? 'http://localhost/' : location.href);
  url.searchParams.set('commit', commit);
  url.searchParams.set('relay', relay);
  return new CloneWire(workerPort(url.href), CLONING);
}
