/* The connections a request of a network client keeps open to talk over, for its page and for the agent: to connect, to
   send a message, to read what was said, and to disconnect. The page is told of every line; the agent waits a moment for
   an answer, and reads on from the line it read to. */
import type {
  SocketAsked,
  SocketOpened,
  ToolDeclaring,
  ToolServiceHost,
} from '../../../../../core/platform/service/tool-service';
import type { ToolCall, ToolCalls } from '../../../../../core/platform/service/tool-call';
import type { Body, Said, Talk } from '../format/answer';
import { bytesOf } from '../format/bytes';
import type { MessageForm, NetRequest } from '../document';
import { filled, withoutSecrets } from '../format/variables';
import { args, idIn, keyOf, REQUEST, requestIn, secretsOf, tell, worded, type DocumentOf } from './request';
import { talkSaid } from './said';
import { bodyOf, noteOf } from './sockets';

/* the connections that are open, by person, item and request; each is closed when nobody used it for a while */
interface Line {
  readonly socket: SocketOpened;
  readonly lines: Said[];
  readonly started: number;
  open: boolean;
  idle?: ReturnType<typeof setTimeout>;
}
const talks = new Map<string, Line>();
const IDLE_MS = 10 * 60_000;
const MOST_LINES = 2000;
const MOST_TALKS = 50;
/* the longest a call waits for what comes over a connection, and how long after a line more is still waited for */
const MOST_WAIT_S = 30;
const QUIET_MS = 150;
/* how long the agent waits for what answers a message it sent, or for a greeting once it connected */
const ANSWER_MS = 3000;
const GREETING_MS = 500;
const LOOK_MS = 25;

/* waits until something was said from a line on and nothing more follows it, the connection closed, or the time is up */
async function saidFrom(talk: Line, from: number, ms: number): Promise<void> {
  const end = performance.now() + ms;
  let count = talk.lines.length;
  let still = performance.now();
  while (talk.open && performance.now() < end) {
    if (talk.lines.length !== count) {
      count = talk.lines.length;
      still = performance.now();
    }
    if (count > from && performance.now() - still >= QUIET_MS) {
      return;
    }
    await new Promise(done => setTimeout(done, LOOK_MS));
  }
}

/** Closes every connection, as when the tool is unloaded. */
export function closeTalks(): void {
  for (const talk of talks.values()) {
    clearTimeout(talk.idle);
    talk.socket.close();
  }
  talks.clear();
}

/** The calls of a protocol that talks. */
export function talkCalls(
  document: DocumentOf,
  tool: ToolDeclaring,
  connects: (request: NetRequest) => SocketAsked,
): ToolCalls {
  /* the connection of a request, by the id or the name it is asked with */
  const keyIn = async (host: ToolServiceHost, request: string): Promise<{ id: string; talk?: Line | undefined }> => {
    const id = await idIn(document, host, request, talks);
    return { id, talk: talks.get(keyOf(host, id)) };
  };
  /* a connection that nobody used for a while is closed, so that none stays open behind a page that was closed */
  const used = (key: string, talk: Line): void => {
    clearTimeout(talk.idle);
    talk.idle = setTimeout(() => {
      talk.socket.close();
      talks.delete(key);
    }, IDLE_MS);
    (talk.idle as { unref?: () => void }).unref?.();
  };
  const stateOf = (talk: Line | undefined, from = 0): Talk => ({
    open: talk?.open ?? false,
    lines: talk?.lines.slice(from) ?? [],
    count: talk?.lines.length ?? 0,
  });
  /* what was said from a line on, in words for the agent, once it had a moment to come; no secret is told */
  const words = async (host: ToolServiceHost, request: string, from: number, ms: number): Promise<string> => {
    const { talk } = await keyIn(host, request);
    if (talk) {
      await saidFrom(talk, from, ms);
    }
    return withoutSecrets(talkSaid(stateOf(talk, from), from), await secretsOf(host));
  };
  const say = (host: ToolServiceHost, request: string, talk: Line, way: Said['way'], body: Body): void => {
    if (talk.lines.length < MOST_LINES) {
      talk.lines.push({ at: Math.round(performance.now() - talk.started), way, body });
      if (talk.lines.length === MOST_LINES) {
        talk.lines.push({
          at: Math.round(performance.now() - talk.started),
          way: 'note',
          body: noteOf('What comes from here on is not kept. Connect again to go on.'),
        });
      }
      tell(host, 'said', request);
    }
  };
  const open: ToolCall<{ request: string }, Talk> = {
    title: 'Connect',
    arguments: args({ request: REQUEST }, ['request']),
    async run({ request }, host) {
      const doc = await document(host);
      const found = requestIn(doc, request);
      const key = keyOf(host, found.id);
      const before = talks.get(key);
      if (before) {
        clearTimeout(before.idle);
        before.open = false;
        before.socket.close();
        talks.delete(key);
      }
      if (talks.size >= MOST_TALKS) {
        throw new Error(
          `${MOST_TALKS} connections are open here, which is the most there are at once. Close one first.`,
        );
      }
      const secrets = await secretsOf(host);
      const early: Array<() => void> = [];
      let talk: Line | undefined;
      const soon = (run: () => void): void => {
        if (talk) {
          run();
        } else {
          early.push(run);
        }
      };
      const opened = async (): Promise<SocketOpened> =>
        host.io(tool).open(connects(filled(doc, found, secrets)), {
          heard: data => {
            soon(() => {
              if (talk) {
                say(host, found.id, talk, 'heard', bodyOf(data));
              }
            });
          },
          closed: why => {
            soon(() => {
              if (talk) {
                const isOpen = talk.open;
                talk.open = false;
                if (isOpen) {
                  say(host, found.id, talk, 'note', noteOf(why ? `Closed: ${why}` : 'Closed'));
                }
              }
            });
          },
        });
      let socket: SocketOpened;
      try {
        socket = await opened();
      } catch (error) {
        throw new Error(withoutSecrets(worded(error), secrets), { cause: error });
      }
      talk = { socket, lines: [], started: performance.now(), open: true };
      talks.set(key, talk);
      used(key, talk);
      /* a page that shows an earlier connection of the request starts over */
      tell(host, 'connected', found.id);
      say(host, found.id, talk, 'note', noteOf(`Connected${socket.said ? ` ${socket.said}` : ''}`));
      early.forEach(run => {
        run();
      });
      return stateOf(talk);
    },
    agent: {
      openWorld: true,
      description:
        'Connects to the address of a request and stays connected, to talk over it with say, heard and hang_up; send does not need it. One that is open for the request is closed first. The connection is shared with the person who looks at the request, and is closed after 10 minutes in which nobody used it.',
      meta: {
        title: 'Connect',
        effect: { does: 'changes', repeatable: false },
        when: 'Use it where a service is talked with in turns, or tells of things by itself. For one exchange, send the request.',
      },
      said: answer => talkSaid(answer, 0),
      saidWith: (_, { request }, host) => words(host, request, 1, GREETING_MS),
    },
  };
  const sayCall: ToolCall<{ request: string; message: string; as?: MessageForm }, Talk> = {
    title: 'Send a message over the connection',
    arguments: args(
      {
        request: REQUEST,
        message: { type: 'string', maxLength: 1_000_000, description: 'The message.' },
        as: { type: 'string', enum: ['text', 'hex', 'base64'], description: 'How the message is written.' },
      },
      ['request', 'message'],
    ),
    async run({ request, message, as }, host) {
      const { id, talk } = await keyIn(host, request);
      if (!talk?.open) {
        throw new Error('The connection is closed. Connect again to talk over it.');
      }
      const data = bytesOf({ value: message, as });
      talk.socket.send(data);
      used(keyOf(host, id), talk);
      say(host, id, talk, 'sent', bodyOf(data));
      return stateOf(talk, talk.lines.length);
    },
    agent: {
      openWorld: true,
      description:
        'Sends a message over the connection of a request that open made, as it is written: a variable in it is not filled in. Answers what was received within 3 seconds; heard waits longer. The messages the request itself holds are not sent by it.',
      meta: { title: 'Send a message over the connection', effect: { does: 'changes', repeatable: false } },
      said: answer => talkSaid(answer, answer.count),
      saidWith: (answer, { request }, host) => words(host, request, answer.count, ANSWER_MS),
    },
  };
  const heard: ToolCall<{ request: string; from?: number; wait?: number }, Talk> = {
    title: 'Read what was said over the connection',
    arguments: args(
      {
        request: REQUEST,
        from: {
          type: 'integer',
          minimum: 0,
          description: 'The first line that is wanted, counted from 0; all of them where it is left out.',
        },
        wait: {
          type: 'integer',
          minimum: 0,
          maximum: MOST_WAIT_S,
          description: 'How many seconds to wait where nothing was said from that line on; none where it is left out.',
        },
      },
      ['request'],
    ),
    async run({ request, from = 0, wait = 0 }, host) {
      const { id, talk } = await keyIn(host, request);
      if (talk?.open) {
        used(keyOf(host, id), talk);
        if (wait && talk.lines.length <= from) {
          await saidFrom(talk, from, wait * 1000);
        }
      }
      return stateOf(talk, from);
    },
    agent: {
      openWorld: true,
      description:
        'Reads what was sent and received over the connection of a request, from a line on, and says whether it is still open.',
      meta: { title: 'Read what was said over the connection', effect: { does: 'reads' } },
      said: (answer, { from = 0 }) => talkSaid(answer, from),
      saidWith: async (answer, { from = 0 }, host) => withoutSecrets(talkSaid(answer, from), await secretsOf(host)),
    },
  };
  const hangUp: ToolCall<{ request: string }, Talk> = {
    title: 'Disconnect',
    arguments: args({ request: REQUEST }, ['request']),
    async run({ request }, host) {
      const { id, talk } = await keyIn(host, request);
      if (talk?.open) {
        clearTimeout(talk.idle);
        talk.socket.close();
        talk.open = false;
        say(host, id, talk, 'note', noteOf('Disconnected'));
      }
      return stateOf(talk);
    },
    agent: {
      openWorld: true,
      description: 'Closes the connection of a request. What was said over it can still be read.',
      meta: { title: 'Disconnect', effect: { does: 'changes', repeatable: true } },
      said: () => 'The connection is closed.',
    },
  };
  return { open, say: sayCall, heard, hang_up: hangUp };
}
