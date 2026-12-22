/* How overpass_query asks the Overpass API: each endpoint of the list in its order, until one answers. An endpoint that
   cannot be reached, is busy (429), fails (5xx), takes too long, or answers that the query ran out of time or memory on
   it is passed over for the next; a query the endpoint refuses as wrong (400) is wrong at every endpoint, so the agent is
   told why at once. Only where no endpoint answers is it answered with an error, naming what each said. Nothing it says
   holds a token or an endpoint's parameters, which may hold a key. */
import type { ToolFunctionHost } from '../../../../../../core/platform/service/functions';
import {
  addressOf,
  DEFAULT_USER_AGENT,
  endpointsIn,
  SETTING,
  shownAddress,
  tokenKey,
  type Endpoint,
} from '../../endpoints';
import { present } from '../../../../../../core/platform/present';

/* how long one endpoint is waited for, in seconds, where the agent says nothing, and at most */
export const WAIT_SECONDS = 180;
export const MOST_WAIT_SECONDS = 900;
/* how much of an answer the agent is given, in characters, where it says nothing, and at most */
export const ANSWER_CHARACTERS = 60_000;
export const MOST_ANSWER_CHARACTERS = 400_000;
/* how much of what an endpoint said of a failure is told */
const MOST_REASON = 300;

/** What overpass_query is asked. */
export interface Asked {
  readonly query: string;
  readonly waitSeconds?: number;
  readonly maxCharacters?: number;
}
/** What overpass_query answers: the words the agent is told, and the endpoint that answered. */
export interface Answered {
  readonly said: string;
  readonly by: string;
}

/* the words of an answer that is a page, as an endpoint's error is: its text without its tags, on one line */
const plain = (text: string): string =>
  text
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^<>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const shortened = (text: string): string => (text.length > MOST_REASON ? `${text.slice(0, MOST_REASON)}…` : text);

/* What an answer of 200 says went wrong on the endpoint, where it does: Overpass answers a query that ran out of time
   or memory with a remark of a runtime error, in JSON, XML or CSV alike. */
export function runtimeErrorIn(text: string): string | undefined {
  const head = text.slice(0, 4000);
  const json = /"remark"\s*:\s*"([^"]*runtime error[^"]*)"/i.exec(head);
  if (json) {
    return json[1];
  }
  const xml = /<remark>(?=[^<]*runtime error)([^<]*)<\/remark>/i.exec(head);
  if (xml) {
    return present(xml[1], 'xml[1]').trim();
  }
  return undefined;
}

/** Thrown where the query is wrong: every endpoint would refuse it. */
export class QueryRefused extends Error {}

/** Asks the endpoints in their order until one answers, as the settings list them for the person the agent works for. */
export async function askOverpass(asked: Asked, host: ToolFunctionHost): Promise<Answered> {
  if (!host.offered.network) {
    throw new Error(
      'This Plicea reaches no network for its tools, as the online version in a browser: OSM Overpass can be asked from the Plicea program alone.',
    );
  }
  const kept = await host.setting(SETTING.endpoints);
  const endpoints = endpointsIn(typeof kept === 'string' ? kept : undefined);
  if (!endpoints.length) {
    throw new Error(
      'No Overpass endpoint is listed in the settings of OSM Overpass (Settings > Tools > OSM Overpass). Ask the person to list one.',
    );
  }
  const agent = await host.setting(SETTING.userAgent);
  const userAgent = typeof agent === 'string' && agent.trim() ? agent.trim() : DEFAULT_USER_AGENT;
  const waitMs = Math.min(asked.waitSeconds ?? WAIT_SECONDS, MOST_WAIT_SECONDS) * 1000;
  const most = Math.min(asked.maxCharacters ?? ANSWER_CHARACTERS, MOST_ANSWER_CHARACTERS);

  const failed: string[] = [];
  for (const endpoint of endpoints) {
    const outcome = await askOne(endpoint, asked.query, { host, userAgent, waitMs });
    if ('refused' in outcome) {
      throw new QueryRefused(outcome.refused);
    }
    if ('failed' in outcome) {
      failed.push(`${shownAddress(endpoint)}: ${outcome.failed}`);
      continue;
    }
    const text = outcome.text;
    const shown = text.length > most ? text.slice(0, most) : text;
    const cut =
      text.length > most
        ? `\n\n… the answer is ${text.length} characters long, and only the first ${most} are shown. Narrow the query (a smaller area, fewer tags, out tags or out ids, out count, or [out:csv(...)]) or ask for more with maxCharacters.`
        : '';
    const before = failed.length
      ? ` It was asked after ${failed.length} endpoint(s) that did not answer: ${failed.join('; ')}.`
      : '';
    return {
      by: shownAddress(endpoint),
      said: `${shownAddress(endpoint)} answered the query.${before}\n\n${shown}${cut}`,
    };
  }
  throw new Error(
    `No Overpass endpoint answered the query. ${failed.map((one, at) => `${at + 1}. ${one}`).join(' ')} Try again later, or ask the person to check the endpoints in Settings > Tools > OSM Overpass.`,
  );
}

type Outcome = { readonly text: string } | { readonly failed: string } | { readonly refused: string };

/* asks one endpoint, and says what came of it */
async function askOne(
  endpoint: Endpoint,
  query: string,
  { host, userAgent, waitMs }: { host: ToolFunctionHost; userAgent: string; waitMs: number },
): Promise<Outcome> {
  const token = await host.secret(tokenKey(endpoint.id));
  let response: Response;
  try {
    response = await host.ask(addressOf(endpoint), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        Accept: '*/*',
        'User-Agent': userAgent,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: new URLSearchParams({ data: query }).toString(),
      signal: AbortSignal.timeout(waitMs),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    if (name === 'TimeoutError' || name === 'AbortError') {
      return { failed: `it did not answer within ${Math.round(waitMs / 1000)} seconds` };
    }
    const message = error instanceof Error ? error.message : String(error);
    return { failed: shortened(message.split(token ?? '\u0000').join('…')) };
  }
  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    return { failed: `its answer broke off (${error instanceof Error ? error.message : String(error)})` };
  }
  if (response.status === 400) {
    return { refused: `The query is wrong: ${shortened(plain(text)) || 'Bad Request'}` };
  }
  if (!response.ok) {
    const why = shortened(plain(text));
    return {
      failed: `HTTP ${response.status}${response.status === 429 ? ' (too many requests)' : ''}${why ? `: ${why}` : ''}`,
    };
  }
  const runtime = runtimeErrorIn(text);
  if (runtime) {
    return { failed: shortened(runtime) };
  }
  return { text };
}
