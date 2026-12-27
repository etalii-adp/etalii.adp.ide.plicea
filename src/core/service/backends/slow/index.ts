/* A backend around another one that answers late, or not at all. It is there to show what the pages do while they wait,
   and when the storage cannot be reached. */
import type { DescMessage, DescMethodUnary, MessageInitShape, MessageShape } from '@bufbuild/protobuf';
import {
  readsOnly,
  StateSignal,
  Unreachable,
  type Backend,
  type BackendState,
  type CallOptions,
} from '../../../storage/backend';
import type { Event } from '../../../storage/gen/adp/storage/v1/envelope_pb';
import { wait } from '../common/wait';

export interface Slowness {
  /* how long every answer takes */
  delayMs: number;
  /* nothing is answered: the storage is not reachable */
  offline?: boolean;
  /* what is read is answered, and nothing that changes anything */
  refuseCommands?: boolean;
}

/* a call that changes nothing a person made: one that reads, and opening a project */
const reads = (method: { name: string }): boolean => readsOnly(method) || method.name === 'Open';

/* A backend that holds the calls of another one back, to show how a page behaves on a slow connection. */
export class Slow implements Backend {
  readonly name: string;
  private readonly signal: StateSignal;
  private readonly inner: Backend;
  private readonly how: Slowness;

  constructor(inner: Backend, how: Slowness) {
    this.inner = inner;
    this.how = how;

    this.name = `slow ${inner.name}`;
    this.signal = new StateSignal(how.offline ? 'offline' : 'ready');
  }
  async call<I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
    options?: CallOptions,
  ): Promise<MessageShape<O>> {
    await wait(this.how.delayMs);
    if (this.how.offline || (this.how.refuseCommands && !reads(method))) {
      throw new Unreachable();
    }
    return this.inner.call(method, request, options);
  }
  watch(listener: (event: Event) => void): () => void {
    return this.inner.watch(listener);
  }
  get state(): BackendState {
    return this.signal.state;
  }
  onState(listener: (state: BackendState) => void): () => void {
    return this.signal.on(listener);
  }
  close(): void {
    this.inner.close();
  }
}
