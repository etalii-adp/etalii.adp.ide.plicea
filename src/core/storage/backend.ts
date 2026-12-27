/* What a store asks of a backend. A backend answers calls and tells what changed; where it keeps things is its own
   business. The calls are the methods of the contract (contract/adp/storage/v1), so every backend speaks in the same
   messages, whether it is in this page or behind a WebSocket. */
import type { DescMessage, DescMethodUnary, MessageInitShape, MessageShape } from '@bufbuild/protobuf';
import type { Event } from './gen/adp/storage/v1/envelope_pb';
import { Listeners } from './listeners';

/* a command that was understood and not carried out; the message is for the user */
export class Refused extends Error {
  readonly code: string;
  readonly actionLabel: string;
  readonly actionMethod: string;

  constructor(code: string, message: string, actionLabel = '', actionMethod = '') {
    super(message);
    this.code = code;
    this.actionLabel = actionLabel;
    this.actionMethod = actionMethod;

    this.name = 'Refused';
  }
}
/* the backend did not answer: it is not reachable, or took too long */
export class Unreachable extends Error {
  readonly back?: Promise<void> | undefined;

  /* `back` is done once the storage answers after all, where whoever failed goes on asking for it by itself */
  constructor(message = 'The storage does not answer.', back?: Promise<void>) {
    super(message);
    this.back = back;

    this.name = 'Unreachable';
  }
}

/* ready: it answers. connecting: a call waits. offline: calls fail until it is back. */
export type BackendState = 'ready' | 'connecting' | 'offline';

export interface CallOptions {
  /* the id of the call; a command keeps it when it is sent again */
  id?: string;
  /* how long the call may take, where that is longer than a call takes otherwise */
  limitMs?: number;
}
/* How long a call may take that has git talk to another computer (a clone, a fetch, an update, a push) or a tool's
   service at work (a build, an install, a run of tests). git and the tools themselves give up where nothing answers; this
   is for a storage that went away meanwhile. */
export const REMOTE_LIMIT_MS = 30 * 60_000;

export interface Backend {
  /* what it is, for a page that says where its data is kept */
  readonly name: string;
  call: <I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
    options?: CallOptions,
  ) => Promise<MessageShape<O>>;
  /* every change of every store, in order; the changes a command caused arrive before its answer */
  watch: (listener: (event: Event) => void) => () => void;
  readonly state: BackendState;
  onState: (listener: (state: BackendState) => void) => () => void;
  /* what a backend says of where it keeps the data beside its state, where there is something to say: the online version on
     a clone working from what the browser keeps (etalii.adp spec 105, FR-026), or the visitor's work differing from the
     published version (FR-022) */
  readonly notice?: string;
  onNotice?: (listener: () => void) => () => void;
  /* drops what the visitor did and takes the published version again, where the backend keeps a copy of a repository
     for a visitor (the online version on a clone, spec 105 FR-021); it settles once the copy is there again */
  startOver?: () => Promise<void>;
  close: () => void;
}

/* A call that only reads, by the name the contract gives its method. Opening and closing a level of the hierarchy read
   as well: they change what a connection is told, and nothing that is kept. */
export const readsOnly = (method: { name: string }): boolean => /^(Read|Expand|Collapse|Reveal|Find)/.test(method.name);

/* the name a method travels by: "adp.storage.v1.Solution/Rename" */
export const methodName = (method: { parent: { typeName: string }; name: string }): string =>
  `${method.parent.typeName}/${method.name}`;

/* what backends share for their state */
export class StateSignal {
  private current: BackendState;
  private readonly listeners = new Listeners<[state: BackendState]>();
  constructor(start: BackendState = 'ready') {
    this.current = start;
  }
  get state(): BackendState {
    return this.current;
  }
  set(state: BackendState): void {
    if (state === this.current) {
      return;
    }
    this.current = state;
    this.listeners.tell(state);
  }
  on(listener: (state: BackendState) => void): () => void {
    return this.listeners.add(listener);
  }
}
