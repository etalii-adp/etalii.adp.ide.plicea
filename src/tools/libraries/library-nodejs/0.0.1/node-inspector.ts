/* Talks to a Node.js process that is being debugged, over its inspector. */
import {
  type CallFrame,
  type Cdp,
  type Connect,
  type RemoteObject,
  type Target,
  capital,
  pathOfUrl,
  reasonOf,
  typeOf,
  urlsOf,
  valueOf,
} from './inspector';
import { asText } from '../../../../core/platform/as-text';
import { nonEmpty } from '../../../../core/platform/present';

/** The inspectors of the processes of a program, as one debugger that answers the requests of the Debug Adapter
    Protocol the IDE asks (ide-debug, DEBUG_ASKS, and disconnect) and tells its events. */
export class NodeInspector {
  private readonly targets = new Map<number, Target>();
  private nextTarget = 1;
  /* the breakpoints of the IDE, by the path of their file: their lines, and their ids */
  private readonly files = new Map<string, ReadonlyArray<{ readonly id: number; readonly line: number }>>();
  private nextPoint = 1;
  /* the breakpoints of the inspector, by their ids: the breakpoint of the IDE they are */
  private readonly known = new Map<string, { readonly id: number; readonly path: string }>();
  private configured = false;
  /* the frames and the values of a stop, by the numbers the IDE reads them by, until the program runs on */
  private readonly frames = new Map<number, { readonly target: Target; readonly frame: CallFrame }>();
  private readonly references = new Map<number, { readonly target: Target; readonly objectId: string }>();
  private nextNumber = 1;
  private over = false;
  private readonly connect: Connect;
  private readonly told: (event: string, body: unknown) => void;

  constructor(connect: Connect, told: (event: string, body: unknown) => void) {
    this.connect = connect;
    this.told = told;
  }

  /** Attaches to the inspector of a process at the address it said, gives it the breakpoints, and lets it run once
      the IDE said it is ready. */
  async attach(address: string): Promise<void> {
    if (this.over) {
      return;
    }
    const id = this.nextTarget++;
    let target: Target | undefined;
    const opened = await this.connect(address, {
      message: text => {
        if (target) {
          this.heard(target, text);
        }
      },
      closed: () => {
        if (target) {
          this.lost(target);
        }
      },
    });
    target = {
      id,
      name: `process ${id}`,
      send: opened.send,
      close: opened.close,
      next: 1,
      waiting: new Map(),
      scripts: new Map(),
      points: new Map(),
      ran: false,
    };
    this.targets.set(id, target);
    await this.sent(target, 'Runtime.enable');
    await this.sent(target, 'Debugger.enable');
    await this.sent(target, 'Debugger.setPauseOnExceptions', { state: 'uncaught' });
    const named = await this.sent(target, 'Runtime.evaluate', {
      expression: "process.argv.slice(1).map(one => one.split(/[\\\\/]/).pop()).join(' ')",
      returnByValue: true,
    }).catch(() => undefined);
    const words = (named?.result as RemoteObject | undefined)?.value;
    target.name = `node ${typeof words === 'string' && words ? words : `(${id})`}`;
    for (const path of this.files.keys()) {
      await this.placed(target, path);
    }
    this.told('thread', { reason: 'started', threadId: id });
    if (this.configured) {
      await this.ran(target);
    }
  }

  /** Answers a request of the Debug Adapter Protocol, as a debugger that speaks it answers it. */
  async ask<T = unknown>(command: string, args: Record<string, unknown> = {}): Promise<T> {
    return (await this.answer(command, args)) as T;
  }

  /** Lets go of every inspector, as when the program ended. */
  ended(): void {
    this.over = true;
    for (const target of this.targets.values()) {
      this.refused(target, 'The program ended.');
      target.close();
    }
    this.targets.clear();
  }

  private async answer(command: string, args: Record<string, unknown>): Promise<unknown> {
    switch (command) {
      case 'setBreakpoints':
        return this.breakpoints(args);
      case 'configurationDone':
        this.configured = true;
        for (const target of this.targets.values()) {
          await this.ran(target);
        }
        return {};
      case 'threads':
        return { threads: [...this.targets.values()].map(one => ({ id: one.id, name: one.name })) };
      case 'stackTrace':
        return { stackFrames: this.stackOf(Number(args.threadId ?? 0)) };
      case 'scopes':
        return { scopes: this.scopesOf(Number(args.frameId ?? 0)) };
      case 'variables':
        return { variables: await this.variablesOf(Number(args.variablesReference ?? 0)) };
      case 'evaluate':
        return this.evaluated(asText(args.expression), args.frameId as number | undefined);
      case 'continue':
        await this.stepped(Number(args.threadId ?? 0), 'Debugger.resume');
        return { allThreadsContinued: false };
      case 'next':
        await this.stepped(Number(args.threadId ?? 0), 'Debugger.stepOver', 'step');
        return {};
      case 'stepIn':
        await this.stepped(Number(args.threadId ?? 0), 'Debugger.stepInto', 'step');
        return {};
      case 'stepOut':
        await this.stepped(Number(args.threadId ?? 0), 'Debugger.stepOut', 'step');
        return {};
      case 'pause': {
        const thread = Number(args.threadId ?? 0);
        for (const target of this.targets.values()) {
          if ((!thread || target.id === thread) && !target.paused) {
            target.asked = 'pause';
            await this.sent(target, 'Debugger.pause');
          }
        }
        return {};
      }
      case 'disconnect':
        this.ended();
        return {};
      default:
        throw new Error(`The inspector of Node.js is not asked ${command}.`);
    }
  }

  /* sets the breakpoints of a file in every process, in place of those it had */
  private async breakpoints(args: Record<string, unknown>): Promise<unknown> {
    const path = String((args.source as { path?: string } | undefined)?.path ?? '');
    const lines = ((args.breakpoints as Array<{ line: number }> | undefined) ?? []).map(one => one.line);
    const points = lines.map(line => ({ id: this.nextPoint++, line }));
    this.files.set(path, points);
    const verified = new Set<number>();
    for (const target of this.targets.values()) {
      for (const id of await this.placed(target, path)) {
        verified.add(id);
      }
    }
    if (!points.length) {
      this.files.delete(path);
    }
    return {
      breakpoints: points.map(one => ({
        id: one.id,
        line: one.line,
        verified: verified.has(one.id),
        source: { path },
      })),
    };
  }

  /* gives a process the breakpoints of a file, in place of those it had there: the ids of those it found code for */
  private async placed(target: Target, path: string): Promise<number[]> {
    for (const old of target.points.get(path) ?? []) {
      this.known.delete(old);
      await this.sent(target, 'Debugger.removeBreakpoint', { breakpointId: old }).catch(() => undefined);
    }
    const ids: string[] = [];
    const found: number[] = [];
    for (const point of this.files.get(path) ?? []) {
      const set = await this.sent(target, 'Debugger.setBreakpointByUrl', {
        urlRegex: urlsOf(path),
        lineNumber: point.line - 1,
      }).catch(() => undefined);
      const breakpointId = set?.breakpointId;
      if (typeof breakpointId === 'string') {
        ids.push(breakpointId);
        this.known.set(breakpointId, { id: point.id, path });
        if (Array.isArray(set?.locations) && set.locations.length) {
          found.push(point.id);
        }
      }
    }
    target.points.set(path, ids);
    return found;
  }

  /* lets a process that waits for its debugger run */
  private async ran(target: Target): Promise<void> {
    if (!target.ran) {
      target.ran = true;
      await this.sent(target, 'Runtime.runIfWaitingForDebugger').catch(() => undefined);
    }
  }

  /* resumes or steps a process that stopped */
  private async stepped(thread: number, method: string, asked?: Target['asked']): Promise<void> {
    const target = this.targets.get(thread) ?? [...this.targets.values()].find(one => one.paused);
    if (!target?.paused) {
      throw new Error('That process has not stopped.');
    }
    target.asked = asked;
    await this.sent(target, method);
  }

  /* the call stack of a process that stopped */
  private stackOf(thread: number): unknown[] {
    const target = this.targets.get(thread) ?? [...this.targets.values()].find(one => one.paused);
    if (!target) {
      return [];
    }
    return (target.paused?.frames ?? []).map(frame => {
      const id = this.nextNumber++;
      this.frames.set(id, { target, frame });
      const path = pathOfUrl(nonEmpty(frame.url) ?? target.scripts.get(frame.location.scriptId));
      return {
        id,
        name: frame.functionName || '(anonymous)',
        line: frame.location.lineNumber + 1,
        column: (frame.location.columnNumber ?? 0) + 1,
        ...(path ? { source: { path } } : {}),
      };
    });
  }

  /* the scopes of a frame: the global one is expensive, as its variables are many */
  private scopesOf(frameId: number): unknown[] {
    const one = this.frames.get(frameId);
    if (!one) {
      return [];
    }
    return one.frame.scopeChain.map(scope => ({
      name: scope.name ? `${capital(scope.type)} (${scope.name})` : capital(scope.type),
      variablesReference: this.referenced(one.target, scope.object),
      expensive: scope.type === 'global',
    }));
  }

  /* the members of a value, by the reference an earlier answer gave it */
  private async variablesOf(reference: number): Promise<unknown[]> {
    const one = this.references.get(reference);
    if (!one) {
      return [];
    }
    const got = await this.sent(one.target, 'Runtime.getProperties', {
      objectId: one.objectId,
      ownProperties: true,
      generatePreview: false,
    });
    const properties = (got.result ?? []) as Array<{ name: string; value?: RemoteObject }>;
    return properties.flatMap(({ name, value }) =>
      value
        ? [{ name, value: valueOf(value), type: typeOf(value), variablesReference: this.referenced(one.target, value) }]
        : [],
    );
  }

  /* evaluates an expression in a frame of a process that stopped, else in the first process */
  private async evaluated(expression: string, frameId: number | undefined): Promise<unknown> {
    const one = frameId === undefined ? undefined : this.frames.get(frameId);
    const target = one?.target ?? [...this.targets.values()][0];
    if (!target) {
      throw new Error('No process of the program is debugged.');
    }
    const got = one
      ? await this.sent(target, 'Debugger.evaluateOnCallFrame', {
          callFrameId: one.frame.callFrameId,
          expression,
          generatePreview: false,
        })
      : await this.sent(target, 'Runtime.evaluate', { expression, generatePreview: false });
    const result = got.result as RemoteObject;
    const thrown = got.exceptionDetails as { exception?: RemoteObject; text?: string } | undefined;
    if (thrown) {
      throw new Error(thrown.exception ? valueOf(thrown.exception) : (thrown.text ?? 'It threw.'));
    }
    return { result: valueOf(result), type: typeOf(result), variablesReference: this.referenced(target, result) };
  }

  /* a value with members, by a number the IDE reads them by; 0 for one without */
  private referenced(target: Target, value: RemoteObject): number {
    if (!value.objectId || value.subtype === 'null' || value.type === 'function') {
      return 0;
    }
    const id = this.nextNumber++;
    this.references.set(id, { target, objectId: value.objectId });
    return id;
  }

  /* what the inspector of a process wrote: an answer to a request, or an event */
  private heard(target: Target, text: string): void {
    let message: Cdp;
    try {
      message = JSON.parse(text) as Cdp;
    } catch {
      return;
    }
    if (message.id !== undefined) {
      const one = target.waiting.get(message.id);
      target.waiting.delete(message.id);
      if (message.error) {
        one?.refuse(new Error(message.error.message ?? 'The inspector refused it.'));
      } else {
        one?.done(message.result ?? {});
      }
      return;
    }
    const params = message.params ?? {};
    switch (message.method) {
      case 'Debugger.scriptParsed':
        target.scripts.set(String(params.scriptId), asText(params.url));
        return;
      case 'Debugger.paused': {
        target.paused = { frames: (params.callFrames ?? []) as CallFrame[] };
        const reason = reasonOf(asText(params.reason), (params.hitBreakpoints ?? []) as string[], target.asked);
        target.asked = undefined;
        const data = params.data as RemoteObject | undefined;
        this.told('stopped', {
          reason,
          threadId: target.id,
          allThreadsStopped: false,
          ...(reason === 'exception' && data ? { text: valueOf(data) } : {}),
        });
        return;
      }
      case 'Debugger.resumed':
        target.paused = undefined;
        this.frames.clear();
        this.references.clear();
        this.told('continued', { threadId: target.id, allThreadsContinued: false });
        return;
      case 'Debugger.breakpointResolved': {
        const one = this.known.get(String(params.breakpointId));
        const location = params.location as { lineNumber?: number } | undefined;
        if (one) {
          this.told('breakpoint', {
            reason: 'changed',
            breakpoint: {
              id: one.id,
              verified: true,
              ...(location?.lineNumber === undefined ? {} : { line: location.lineNumber + 1 }),
              source: { path: one.path },
            },
          });
        }
        return;
      }
      case 'Runtime.executionContextDestroyed':
        /* the program of the process ended: it waits for its debugger to let go before it exits */
        target.close();
        return;
      default:
        return;
    }
  }

  /* a process whose inspector is gone: it is no thread of the program any more */
  private lost(target: Target): void {
    this.refused(target, 'The process ended.');
    if (this.targets.delete(target.id)) {
      this.told('thread', { reason: 'exited', threadId: target.id });
    }
  }

  private refused(target: Target, why: string): void {
    for (const one of target.waiting.values()) {
      one.refuse(new Error(why));
    }
    target.waiting.clear();
  }

  /* asks the inspector of a process, and answers with its result */
  private sent(target: Target, method: string, params?: Record<string, unknown>): Promise<Record<string, unknown>> {
    const id = target.next++;
    return new Promise((done, refuse) => {
      target.waiting.set(id, { done, refuse });
      target.send(JSON.stringify({ id, method, ...(params ? { params } : {}) }));
    });
  }
}
