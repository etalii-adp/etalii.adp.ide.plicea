/* What the page of a network client asks its service, whatever its protocol, and what of it the agent may ask too: to send
   a request, which reads the request from the document, fills in its variables, exchanges it and holds the answer to its
   checks; the last answers; the secrets of this person, which are set and never answered; and, where the protocol talks,
   a connection that is kept open (talks.ts). What was answered is kept in the memory of the program for the person who
   sent it, and the pages are told only that there is something new. */
import type { SocketAsked, ToolDeclaring, ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import type { ToolCall, ToolCalls } from '../../../../../../core/platform/service/tool-call';
import type { TextForm } from '../../../../../../core/platform/disk';
import type { Answer, AnswerBrief, Exchanged } from '../../format/answer';
import type { NetDocument, NetRequest } from '../../document';
import type { Protocol, Suggestion } from '../../format/protocol';
import { judged } from '../../format/rules';
import { filled, withoutSecrets } from '../../format/variables';
import { judgingOf } from '../judging';
import { args, documentsOf, idIn, keyOf, REQUEST, requestIn, secretsFile, secretsOf, tell, worded } from '../request';
import { answerSaid, briefsSaid } from '../said';
import { talkCalls } from '../talks';

/** How a protocol exchanges a request whose variables are filled in. What cannot be sent, or is not answered, is
    refused. */
export type Exchange = (request: NetRequest, host: ToolServiceHost) => Promise<Exchanged>;
/** What a tool hands the library to have its calls made. */
export interface ClientService {
  readonly protocol: Protocol;
  /** the tool as it declares what it reaches */
  readonly tool: ToolDeclaring;
  readonly form: TextForm<NetDocument>;
  readonly exchange: Exchange;
  /** what a request opens to talk over, where its protocol talks */
  readonly connects?: (request: NetRequest) => SocketAsked;
  /** what the field of the protocol that suggests may hold, for a request */
  readonly suggest?: (request: NetRequest, host: ToolServiceHost) => Promise<Suggestion[]>;
}

/* the last answers, by person, item and request; the oldest is forgotten where there are many */
const answers = new Map<string, Answer>();
const MOST_ANSWERS = 200;
function keepAnswer(key: string, answer: Answer): void {
  answers.delete(key);
  answers.set(key, answer);
  for (const oldest of answers.keys()) {
    if (answers.size <= MOST_ANSWERS) {
      break;
    }
    answers.delete(oldest);
  }
}

/** The calls of the service of a network client: its service/calls. */
export function clientCalls({ protocol, tool, form, exchange, connects, suggest }: ClientService): ToolCalls {
  const document = documentsOf(protocol, form);
  const send: ToolCall<{ request: string }, Answer> = {
    title: 'Send a request',
    arguments: args({ request: REQUEST }, ['request']),
    async run({ request }, host) {
      const doc = await document(host);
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
      /* a service may send back what it was sent */
      saidWith: async (answer, _, host) => withoutSecrets(answerSaid(answer), await secretsOf(host)),
    },
  };

  const last: ToolCall<{ request: string }, Answer | null> = {
    title: 'Read the last answer',
    arguments: args({ request: REQUEST }, ['request']),
    run: async ({ request }, host) => answers.get(keyOf(host, await idIn(document, host, request, answers))) ?? null,
    agent: {
      description: `Tells what a request of the ${protocol.label} was answered when it was last sent, by the person or by you, without sending it again. An answer is kept until Plicea stops.`,
      meta: { title: 'Read the last answer', effect: { does: 'reads' } },
      said: answer => (answer ? answerSaid(answer) : 'It was not sent since Plicea started.'),
      saidWith: async (answer, { request }, host) => {
        if (answer) {
          return withoutSecrets(answerSaid(answer), await secretsOf(host));
        }
        /* a request that is not there is refused with the names there are */
        const { name } = requestIn(await document(host), request);
        return `"${name}" was not sent since Plicea started.`;
      },
    },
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
    agent: {
      description: `Lists which requests of the ${protocol.label} were sent since Plicea started, and whether the last answer of each is valid by its checks.`,
      meta: { title: 'List how the last answers came out', effect: { does: 'reads' } },
      said: found => briefsSaid(found, []),
      saidWith: async (found, _, host) =>
        withoutSecrets(briefsSaid(found, (await document(host)).requests), await secretsOf(host)),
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
      const doc = await document(host);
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
  return connects ? { ...calls, ...talkCalls(document, tool, connects) } : calls;
}
