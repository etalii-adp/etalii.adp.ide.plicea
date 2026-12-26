/* What the page of a network client asks its service, whatever its protocol, and what of it the agent may ask too: to send
   a request, which reads the request from the document, fills in its variables, exchanges it and holds the answer to its
   checks; the last answers; the secrets of this person, which are set and never answered; and, where the protocol talks,
   a connection that is kept open. What was answered is kept in the memory of the program for the person who sent it, and
   the pages are told only that there is something new. */
import type { NetDocument, NetRequest } from '../document';
import type {
  SocketAsked,
  SocketOpened,
  ToolDeclaring,
  ToolServiceHost,
} from '../../../../../core/platform/service/tool-service';
import type { Answer, Exchanged, Said } from '../model/answer';
import type { Protocol, Suggestion } from '../model/protocol';
import type { TextForm } from '../../../../../core/platform/disk';
import type { AgentParameters } from '../../../../../core/platform/service/agent';
import { dumped, fromBase64, sizeSaid, timeSaid } from '../model/bytes';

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
export const answers = new Map<string, Answer>();
const MOST_ANSWERS = 200;
export const keyOf = (host: ToolServiceHost, request: string): string => `${host.account}|${host.item}|${request}`;
/* Keeps an answer, and lets go of the oldest. */
export function keepAnswer(key: string, answer: Answer): void {
  answers.delete(key);
  answers.set(key, answer);
  for (const oldest of answers.keys()) {
    if (answers.size <= MOST_ANSWERS) {
      break;
    }
    answers.delete(oldest);
  }
}

/* the connections that are open, by person, item and request; each is closed when nobody used it for a while */
export interface Line {
  readonly socket: SocketOpened;
  readonly lines: Said[];
  readonly started: number;
  open: boolean;
  idle?: ReturnType<typeof setTimeout>;
}
export const talks = new Map<string, Line>();
export const IDLE_MS = 10 * 60_000;
export const MOST_LINES = 2000;
export const MOST_TALKS = 50;

/** Closes every connection, as when the tool is unloaded. */
export function closeTalks(): void {
  for (const talk of talks.values()) {
    clearTimeout(talk.idle);
    talk.socket.close();
  }
  talks.clear();
}

export const secretsFile = (host: ToolServiceHost): string => `${host.item}.json`;
/* The secrets a request names. */
export async function secretsOf(host: ToolServiceHost): Promise<Record<string, string>> {
  try {
    const read: unknown = JSON.parse((await host.kept(secretsFile(host))) ?? '{}');
    return typeof read === 'object' && read !== null ? (read as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export const args = (properties: AgentParameters['properties'], required: readonly string[] = []): AgentParameters => ({
  type: 'object',
  properties,
  required,
});
export const REQUEST = {
  type: 'string',
  minLength: 1,
  maxLength: 200,
  description: 'The request: its id, or its name where no other request has that name.',
} as const;
export const worded = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/* the most of what was received that the agent reads */
const MOST_SAID = 12_000;
/** An answer in words, for the agent. */
export function answerSaid(answer: Answer): string {
  if (answer.error !== undefined) {
    return `It was not answered: ${answer.error}`;
  }
  const size = answer.received.reduce((sum, body) => sum + body.size, 0);
  const lines = [
    `${answer.valid ? 'Valid' : 'Not valid'}. ${[answer.status, answer.reason].filter(Boolean).join(' ')} from ${answer.address} in ${timeSaid(answer.took.all)}, ${sizeSaid(size)}.`,
    ...answer.judged.map(
      one => `- ${one.ok ? 'holds' : 'does not hold'}: ${one.said}${one.found ? ` (it is ${one.found})` : ''}`,
    ),
    ...(answer.notes ?? []),
  ];
  const headers = [...(answer.headers ?? []), ...(answer.trailers ?? [])];
  if (headers.length) {
    lines.push('', 'Headers:', ...headers.map(([name, value]) => `${name}: ${value}`));
  }
  let left = MOST_SAID;
  answer.received.forEach((body, at) => {
    const text = body.text ?? dumped(fromBase64(body.base64 ?? '').subarray(0, 1024));
    lines.push('', answer.received.length > 1 ? `Message ${at + 1} (${sizeSaid(body.size)}):` : 'Received:');
    lines.push(
      text.slice(0, left) + (text.length > left ? `\n(${text.length - left} more characters are left out)` : ''),
    );
    left = Math.max(0, left - text.length);
  });
  return lines.join('\n');
}
