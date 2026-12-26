/* What a network client asks of the program: sending a request, and talking over a connection that stays open. */
import {
  type ClientService,
  IDLE_MS,
  type Line,
  MOST_LINES,
  MOST_TALKS,
  REQUEST,
  answerSaid,
  answers,
  args,
  keepAnswer,
  keyOf,
  secretsFile,
  secretsOf,
  talks,
  worded,
} from './calls';
import type { ToolCall, ToolCalls } from '../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { type MessageForm, type NetDocument, type NetRequest, isNetDocument } from '../document';
import { namedIn } from '../../../../../core/platform/service/agent-kit';
import type { Answer, AnswerBrief, Body, Exchanged, Said, Talk } from '../model/answer';
import { filled, withoutSecrets } from '../model/variables';
import { judged } from '../model/rules';
import { judgingOf } from './judging';
import type { Suggestion } from '../model/protocol';
import { bodyOf, noteOf } from './sockets';
import { bytesOf } from '../model/bytes';

/** The calls of the service of a network client: its service/calls. */
export function clientCalls({ protocol, tool, form, exchange, connects, suggest }: ClientService): ToolCalls {
  const documentOf = async (host: ToolServiceHost): Promise<NetDocument> => {
    if (!host.document) {
      throw new Error(`The ${protocol.label} has no document here.`);
    }
    const read = form.read(await host.document());
    if (!isNetDocument(read)) {
      throw new Error(`The ${protocol.label} cannot read its document: it has no list of requests.`);
    }
    return read;
  };
  const requestIn = (doc: NetDocument, named: string): NetRequest =>
    doc.requests[
      namedIn(
        doc.requests,
        named,
        'request',
        one => one.id,
        one => one.name,
      )
    ];
  const tell = (host: ToolServiceHost, topic: string, request: string): void => {
    host.push(topic, { item: host.item, request });
  };

  const send: ToolCall<{ request: string }, Answer> = {
    title: 'Send a request',
    arguments: args({ request: REQUEST }, ['request']),
    async run({ request }, host) {
      const doc = await documentOf(host);
      const found = requestIn(doc, request);
      const secrets = await secretsOf(host);
      const started = performance.now();
      const when = new Date().toISOString();
      let exchanged: Exchanged;
      let error: string | undefined;
      let ready = found;
      try {
        ready = filled(doc, found, secrets);
        exchanged = await exchange(ready, host);
      } catch (failed) {
        error = withoutSecrets(worded(failed), secrets);
        exchanged = {
          good: false,
          address: protocol.address(found),
          received: [],
          log: [],
          took: { all: Math.round(performance.now() - started) },
        };
      }
      const holds =
        error === undefined
          ? judged(ready.checks ?? [], exchanged, protocol.usually, judgingOf(host.offered))
          : [{ ok: false, said: protocol.usually, found: error }];
      /* what was sent is told without the secrets in it, and so is what a check compared with */
      const said = (text: string): string => withoutSecrets(text, secrets);
      const answer: Answer = {
        ...exchanged,
        address: said(exchanged.address),
        log: exchanged.log.map(one =>
          one.way === 'heard' || one.body.text === undefined
            ? one
            : { ...one, body: { ...one.body, text: said(one.body.text) } },
        ),
        ...(error === undefined ? {} : { error }),
        judged: holds.map(({ said: words, found: instead, ok }, at) => ({
          ok,
          said: said(words),
          ...(found.checks?.[at] && error === undefined ? { rule: found.checks[at] } : {}),
          ...(instead === undefined ? {} : { found: said(instead) }),
        })),
        valid: holds.every(one => one.ok),
        when,
      };
      keepAnswer(keyOf(host, found.id), answer);
      tell(host, 'answered', found.id);
      return answer;
    },
    agent: {
      openWorld: true,
      description: `Sends a saved request of the ${protocol.label} as it is, and answers what came back: its status, how long it took, whether it is valid by the checks of the request, and what was received. It reaches the service for real, so a request that changes something there changes it. Values of secrets are never shown.`,
      meta: { title: 'Send a request', effect: { does: 'changes', repeatable: false } },
      said: answerSaid,
    },
  };

  const last: ToolCall<{ request: string }, Answer | null> = {
    title: 'Read the last answer',
    arguments: args({ request: REQUEST }, ['request']),
    run: ({ request }, host) => answers.get(keyOf(host, request)) ?? null,
  };
  const lasts: ToolCall<Record<string, never>, AnswerBrief[]> = {
    title: 'Read how the last answers came out',
    arguments: args({}),
    run: (_, host) => {
      const start = keyOf(host, '');
      return [...answers].flatMap(([key, one]) =>
        key.startsWith(start)
          ? [
              {
                request: key.slice(start.length),
                valid: one.valid,
                status: one.error ? 'failed' : (one.status ?? ''),
                wrong: one.judged.flatMap(each => (each.ok ? [] : [`${each.said}: ${each.found ?? 'no'}`])),
              },
            ]
          : [],
      );
    },
  };
  const secrets: ToolCall<Record<string, never>, string[]> = {
    title: 'Read which secrets are set',
    arguments: args({}),
    run: async (_, host) => Object.keys(await secretsOf(host)),
  };
  const setSecret: ToolCall<{ variable: string; value: string }, string[]> = {
    title: 'Set a secret',
    arguments: args(
      {
        variable: { type: 'string', minLength: 1, maxLength: 60, description: 'The variable, by its id.' },
        value: { type: 'string', maxLength: 20_000, description: 'Its value; empty forgets it.' },
      },
      ['variable', 'value'],
    ),
    async run({ variable, value }, host) {
      const { [variable]: _, ...others } = await secretsOf(host);
      const now = value ? { ...others, [variable]: value } : others;
      if (Object.keys(now).length) {
        await host.keep(secretsFile(host), JSON.stringify(now));
      } else {
        await host.forget(secretsFile(host));
      }
      return Object.keys(now);
    },
  };
  const suggests: ToolCall<{ request: string }, Suggestion[]> = {
    title: 'Ask what can be called',
    arguments: args({ request: REQUEST }, ['request']),
    async run({ request }, host) {
      const doc = await documentOf(host);
      const known = await secretsOf(host);
      try {
        return suggest ? await suggest(filled(doc, requestIn(doc, request), known), host) : [];
      } catch (error) {
        throw new Error(withoutSecrets(worded(error), known), { cause: error });
      }
    },
    agent: {
      openWorld: true,
      description: `Lists what a request of the ${protocol.label} can call at its address, with a message to fill in for each. The request needs its address, and may name any method for now.`,
      meta: { title: 'List what can be called', effect: { does: 'reads' } },
      said: found =>
        found.length
          ? found
              .map(one => `- ${one.value} (${one.label})${one.sets ? `: ${JSON.stringify(one.sets)}` : ''}`)
              .join('\n')
          : 'It has nothing that can be called.',
    },
  };
  const calls: ToolCalls = {
    ...(suggest ? { suggest: suggests } : {}),
    send,
    last,
    lasts,
    secrets,
    set_secret: setSecret,
  };
  if (!connects) {
    return calls;
  }

  /* a connection that nobody used for a while is closed, so that none stays open behind a page that was closed */
  const used = (key: string, talk: Line): void => {
    clearTimeout(talk.idle);
    talk.idle = setTimeout(() => {
      talk.socket.close();
      talks.delete(key);
    }, IDLE_MS);
    (talk.idle as { unref?: () => void }).unref?.();
  };
  const talkOf = (host: ToolServiceHost, request: string): Line => {
    const talk = talks.get(keyOf(host, request));
    if (!talk?.open) {
      throw new Error('The connection is closed. Connect again to talk over it.');
    }
    return talk;
  };
  const stateOf = (talk: Line | undefined, from = 0): Talk => ({
    open: talk?.open ?? false,
    lines: talk?.lines.slice(from) ?? [],
    count: talk?.lines.length ?? 0,
  });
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
      const doc = await documentOf(host);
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
      const asked = connects(filled(doc, found, await secretsOf(host)));
      const early: Array<() => void> = [];
      let talk: Line | undefined;
      const soon = (run: () => void): void => {
        if (talk) {
          run();
        } else {
          early.push(run);
        }
      };
      const socket = await host.io(tool).open(asked, {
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
      talk = { socket, lines: [], started: performance.now(), open: true };
      talks.set(key, talk);
      used(key, talk);
      say(host, found.id, talk, 'note', noteOf(`Connected${socket.said ? ` ${socket.said}` : ''}`));
      early.forEach(run => {
        run();
      });
      return stateOf(talk);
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
    run({ request, message, as }, host) {
      const talk = talkOf(host, request);
      const data = bytesOf({ value: message, as });
      talk.socket.send(data);
      used(keyOf(host, request), talk);
      say(host, request, talk, 'sent', bodyOf(data));
      return stateOf(talk, talk.lines.length);
    },
  };
  const heard: ToolCall<{ request: string; from: number }, Talk> = {
    title: 'Read what was said over the connection',
    arguments: args(
      { request: REQUEST, from: { type: 'integer', minimum: 0, description: 'The first line that is wanted.' } },
      ['request', 'from'],
    ),
    run({ request, from }, host) {
      const key = keyOf(host, request);
      const talk = talks.get(key);
      if (talk?.open) {
        used(key, talk);
      }
      return stateOf(talk, from);
    },
  };
  const hangUp: ToolCall<{ request: string }, Talk> = {
    title: 'Disconnect',
    arguments: args({ request: REQUEST }, ['request']),
    run({ request }, host) {
      const talk = talks.get(keyOf(host, request));
      if (talk?.open) {
        clearTimeout(talk.idle);
        talk.socket.close();
        talk.open = false;
        say(host, request, talk, 'note', noteOf('Disconnected'));
      }
      return stateOf(talk);
    },
  };
  return { ...calls, open, say: sayCall, heard, hang_up: hangUp };
}
