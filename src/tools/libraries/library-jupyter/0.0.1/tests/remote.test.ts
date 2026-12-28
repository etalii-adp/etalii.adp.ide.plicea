/* A kernel of a Jupyter server, as the page and the service speak with it (remote.ts, etalii.adp spec 123, FR-044 to
   FR-046): a run ends once both its reply and the kernel's idle after it arrived, in whichever order; what it says
   arrives as outputs; a cell that asks for input is answered with an empty line; and a kernel that ends aborts what
   waits. The wire here is a stand-in that answers as a kernel does. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type KernelWire, made, remoteKernel, type WireMessage } from '../remote';
import { applied, NOTHING_RAN, type OutputMessage } from '../protocol';
import type { KernelSpec } from '../kernel';
import { nth } from '../../../../../core/platform/present';

const SPEC: KernelSpec = { name: 'python3', display: 'Python 3 (on this computer)', language: 'python', way: 'local' };

/* a wire whose kernel answers each request with what answer makes of it */
class StandIn {
  readonly sent: WireMessage[] = [];
  private readonly heard = new Set<(one: WireMessage) => void>();
  private readonly gone = new Set<(why: string) => void>();
  answer: (request: WireMessage, say: (one: WireMessage) => void) => void = () => undefined;

  readonly wire: KernelWire = {
    send: message => {
      this.sent.push(message);
      this.answer(message, one => {
        this.say(one);
      });
    },
    heard: listener => {
      this.heard.add(listener);
      return () => this.heard.delete(listener);
    },
    ended: listener => {
      this.gone.add(listener);
      return () => this.gone.delete(listener);
    },
    interrupt: () => Promise.resolve(),
    restart: () => Promise.resolve(),
    shutdown: () => Promise.resolve(),
  };

  say(one: WireMessage): void {
    for (const listener of this.heard) {
      listener(one);
    }
  }

  end(why: string): void {
    for (const listener of this.gone) {
      listener(why);
    }
  }
}

/* what a kernel says of a request: the kernel's messages on iopub and shell, with the request as their parent */
const said = (request: WireMessage, channel: WireMessage['channel'], type: string, content: unknown): WireMessage =>
  made('kernel', channel, type, content, request.header);

/* runs code and gathers its outputs */
async function ran(kernel: ReturnType<typeof remoteKernel>, code: string) {
  let running = NOTHING_RAN;
  const messages: OutputMessage[] = [];
  const done = await kernel.execute(code, message => {
    messages.push(message);
    running = applied(running, message);
  });
  return { done, outputs: running.outputs, messages };
}

test('a run ends with its reply and the idle after it, its stream and result as outputs', async () => {
  const kernel = new StandIn();
  kernel.answer = (request, say) => {
    say(said(request, 'iopub', 'status', { execution_state: 'busy' }));
    say(said(request, 'iopub', 'stream', { name: 'stdout', text: 'hello\n' }));
    say(said(request, 'iopub', 'execute_result', { execution_count: 1, data: { 'text/plain': '2' }, metadata: {} }));
    /* the idle comes before the reply, as it may */
    say(said(request, 'iopub', 'status', { execution_state: 'idle' }));
    say(said(request, 'shell', 'execute_reply', { status: 'ok', execution_count: 1 }));
  };
  const remote = remoteKernel(SPEC, kernel.wire);
  const { done, outputs } = await ran(remote, 'print("hello"); 1 + 1');
  assert.deepEqual(done, { status: 'ok', count: 1 });
  assert.deepEqual(
    outputs.map(one => one.output_type),
    ['stream', 'execute_result'],
  );
  assert.equal(remote.status(), 'idle');
  assert.equal(nth(kernel.sent, 0).header.msg_type, 'execute_request');
  assert.equal(nth(kernel.sent, 0).channel, 'shell');
});

test('an error is a run that failed, with its traceback as an output', async () => {
  const kernel = new StandIn();
  kernel.answer = (request, say) => {
    say(said(request, 'iopub', 'error', { ename: 'ZeroDivisionError', evalue: 'division by zero', traceback: ['…'] }));
    say(said(request, 'shell', 'execute_reply', { status: 'error', execution_count: 2 }));
    say(said(request, 'iopub', 'status', { execution_state: 'idle' }));
  };
  const { done, outputs } = await ran(remoteKernel(SPEC, kernel.wire), '1 / 0');
  assert.deepEqual(done, { status: 'error', count: 2 });
  assert.equal(outputs[0]?.output_type, 'error');
});

test('a cell that asks for input is answered with an empty line, and told so', async () => {
  const kernel = new StandIn();
  kernel.answer = (request, say) => {
    if (request.header.msg_type !== 'execute_request') {
      return;
    }
    say(said(request, 'stdin', 'input_request', { prompt: 'name? ', password: false }));
    say(said(request, 'shell', 'execute_reply', { status: 'ok', execution_count: 3 }));
    say(said(request, 'iopub', 'status', { execution_state: 'idle' }));
  };
  const { done, messages } = await ran(remoteKernel(SPEC, kernel.wire), 'input("name? ")');
  assert.equal(done.status, 'ok');
  const reply = kernel.sent.find(one => one.header.msg_type === 'input_reply');
  assert.ok(reply);
  assert.equal(reply.channel, 'stdin');
  assert.deepEqual(reply.content, { value: '' });
  assert.ok(messages.some(one => one.type === 'stream' && one.name === 'stderr'));
});

test('a kernel that ends aborts the run that waits and is dead', async () => {
  const kernel = new StandIn();
  const remote = remoteKernel(SPEC, kernel.wire);
  const running = ran(remote, 'while True: pass');
  kernel.end('The kernel ended.');
  const { done, messages } = await running;
  assert.deepEqual(done, { status: 'aborted', count: null });
  assert.ok(messages.some(one => one.type === 'stream' && one.text.includes('The kernel ended.')));
  assert.equal(remote.status(), 'dead');
});

test('messages of another run, and of none, are no outputs of this one', async () => {
  const kernel = new StandIn();
  kernel.answer = (request, say) => {
    const other = made('kernel', 'shell', 'execute_request', {});
    say(said(other, 'iopub', 'stream', { name: 'stdout', text: 'not mine\n' }));
    say(said(request, 'shell', 'execute_reply', { status: 'ok', execution_count: 4 }));
    say(said(request, 'iopub', 'status', { execution_state: 'idle' }));
  };
  const { outputs } = await ran(remoteKernel(SPEC, kernel.wire), 'pass');
  assert.deepEqual(outputs, []);
});
