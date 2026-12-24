/* What answers the calls of the contract in the program's service: a store registers the calls it answers, and a
   call arrives and leaves as an encoded message, as over a connection, so nothing a caller holds is shared with it. */
import {
  create,
  fromBinary,
  toBinary,
  type DescMessage,
  type DescMethodUnary,
  type MessageInitShape,
  type MessageShape,
} from '@bufbuild/protobuf';
import { methodName, Refused } from '../../storage/backend';
import { EventSchema, type Event } from '../../storage/gen/adp/storage/v1/envelope_pb';
import { asked } from './activity';
import { Connection } from './open-levels';
import { present } from '../../platform/present';

/* one call: its id, the user it is made for, and the connection it came over, where it came over one */
export interface Call {
  id: string;
  user: string;
  connection?: Connection;
}

interface Handler {
  input: DescMessage;
  output: DescMessage;
  run: (request: never, call: Call) => unknown;
  /* answered afresh every time it is sent, with nothing remembered of its answer */
  afresh: boolean;
}

/* how many answers are remembered, so a command that is sent again is not carried out twice */
const REMEMBERED = 400;

/* The server of a backend's side: it answers each call by its method, once, and tells events to who watches. */
export class Server {
  private readonly handlers = new Map<string, Handler>();
  private readonly watchers = new Set<{ listener: (event: Event) => void; connection: Connection }>();
  private readonly answered = new Map<string, Uint8Array | Refused>();
  /* the commands that are carried out at this moment, by who sent them under which id */
  private readonly underWay = new Map<string, Promise<Uint8Array>>();
  /* told after a call changed something that is kept: the ids of the projects it changed, of those where only a
     window's own state changed, which nobody else needs to hear of, and of those where the conversations with the agent
     changed */
  applied: (projectIds: string[], quietIds: string[], talkedIds: string[]) => void = () => {
    /* nothing keeps it */
  };
  readonly changed = new Set<string>();
  readonly quiet = new Set<string>();
  /* the conversations with the agent are the user's own: another window takes them in, and the project is as it was */
  readonly talked = new Set<string>();
  user = '';
  /* Answers a call within what holds for the project it names: the program has a project's own versions of tools hold
     while it answers for that project (src/core/service/workspace/tool-loading.ts); elsewhere nothing more is done. */
  within: <T>(projectId: string, run: () => T) => T = (_projectId, run) => run();

  on<I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    run: (request: MessageShape<I>, call: Call) => MessageInitShape<O> | Promise<MessageInitShape<O>>,
    afresh = false,
  ): void {
    this.handlers.set(methodName(method), {
      input: method.input,
      output: method.output,
      run: run as Handler['run'],
      afresh,
    });
  }

  /* whether a call of this method is answered here: a tool that serves it registered it */
  answers(method: DescMethodUnary<DescMessage, DescMessage>): boolean {
    return this.handlers.has(methodName(method));
  }

  /* Makes a call of the contract from inside the program, as a page would make it over a connection: encoded, answered
     by the store that registered it, remembered and told as any call. The agent a person set changes the hierarchy
     this way, so that what it does is the same command a person's page sends. */
  async run<I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
    call: Call,
  ): Promise<MessageShape<O>> {
    const bytes = await this.handle(
      methodName(method),
      toBinary(method.input, create(method.input, request)),
      call.id,
      call.connection,
    );
    return fromBinary(method.output, bytes);
  }

  /* answers one call: the encoded response, or a Refused thrown */
  async handle(method: string, request: Uint8Array, id: string, connection?: Connection): Promise<Uint8Array> {
    /* an answer is remembered for who it was given to: another account that sends the same id is answered afresh */
    const key = (connection?.account ?? '') + '/' + id;
    const before = this.answered.get(key);
    if (before) {
      if (before instanceof Refused) {
        throw before;
      }
      return before;
    }
    const handler = this.handlers.get(method);
    if (!handler) {
      throw new Error(`No such call: ${method}`);
    }
    if (handler.afresh) {
      return this.carryOut(handler, key, request, id, connection);
    }
    /* A command that is sent again while it is still carried out, as after a connection that was lost, is carried out
       once: both are answered with the one answer. */
    let going = this.underWay.get(key);
    if (!going) {
      going = this.carryOut(handler, key, request, id, connection).finally(() => this.underWay.delete(key));
      this.underWay.set(key, going);
    }
    return going;
  }
  private async carryOut(
    handler: Handler,
    key: string,
    request: Uint8Array,
    id: string,
    connection?: Connection,
  ): Promise<Uint8Array> {
    /* what a page asks for goes before work that nobody waits for (activity.ts) */
    const answered = asked();
    try {
      const decoded = fromBinary(handler.input, request) as { projectId?: unknown };
      const projectId = typeof decoded.projectId === 'string' ? decoded.projectId : '';
      const result = await this.within(projectId, () =>
        handler.run(decoded as never, {
          id,
          user: this.user,
          connection,
        }),
      );
      const bytes = toBinary(handler.output, create(handler.output, result as MessageInitShape<DescMessage>));
      if (!handler.afresh) {
        this.remember(key, bytes);
      }
      return bytes;
    } catch (error) {
      if (error instanceof Refused && !handler.afresh) {
        this.remember(key, error);
      }
      throw error;
    } finally {
      answered();
      this.settle();
    }
  }
  /* says which projects changed since it was last said */
  settle(): void {
    if (!this.changed.size && !this.quiet.size && !this.talked.size) {
      return;
    }
    const ids = [...this.changed];
    const talked = [...this.talked];
    const quiet = [...this.quiet].filter(name => !this.changed.has(name) && !this.talked.has(name));
    this.changed.clear();
    this.quiet.clear();
    this.talked.clear();
    this.applied(ids, quiet, talked);
  }
  /* Carries out something nobody called for at that moment, such as an answer that is ready later. A backend that keeps
     its state puts its own way of doing that here, so the change is kept as a call's would be. */
  later: (run: () => void) => void = run => {
    run();
    this.settle();
  };
  private remember(key: string, answer: Uint8Array | Refused): void {
    this.answered.set(key, answer);
    if (this.answered.size > REMEMBERED) {
      this.answered.delete(present(this.answered.keys().next().value, 'this.answered.keys().next().value'));
    }
  }

  /* tells what changed in a store: every connection the same, or each what is for it, and a connection nothing is
     for is not told */
  emit<D extends DescMessage>(
    store: string,
    projectId: string,
    revision: number,
    call: Call,
    schema: D,
    changes: MessageInitShape<D> | MessageShape<D> | ((connection: Connection) => MessageInitShape<D> | null),
  ): void {
    const event = (told: MessageInitShape<D> | MessageShape<D>): Event =>
      create(EventSchema, {
        store,
        projectId,
        revision,
        cause: call.id,
        user: call.user,
        changes: toBinary(schema, create(schema, told as MessageInitShape<D>)),
      });
    const same = typeof changes === 'function' ? undefined : event(changes);
    for (const watcher of [...this.watchers]) {
      if (same) {
        watcher.listener(same);
        continue;
      }
      const told = (changes as (connection: Connection) => MessageInitShape<D> | null)(watcher.connection);
      if (told) {
        watcher.listener(event(told));
      }
    }
  }
  /* every connection something is told to */
  connections(each: (connection: Connection) => void): void {
    for (const watcher of this.watchers) {
      each(watcher.connection);
    }
  }
  /* what changes is told to a listener, as it is for the connection the listener is of */
  watch(listener: (event: Event) => void, connection = new Connection()): () => void {
    const watcher = { listener, connection };
    this.watchers.add(watcher);
    return () => {
      this.watchers.delete(watcher);
    };
  }
}
