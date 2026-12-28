/* How the sources that live at Anthropic are asked (etalii.adp spec 119, research R1, R2): over ide-io's network face,
   by the hosts the tool declares, with a key the tool's service read and never answers. A refusal is an Error whose
   sentence a person can act on, which the page puts in Problems (FR-034). */
import type { ToolCallIo } from '../../../../../../core/platform/service/tool-service';

export const ANTHROPIC = 'https://api.anthropic.com';
/* how Anthropic is asked: ide-io's network face for this tool */
export type Ask = ToolCallIo['ask'];

/* what a refusal of Anthropic's says, as a person reads it */
function refusalOf(status: number, said: string, what: string): string {
  let detail = '';
  try {
    const error = (JSON.parse(said) as { error?: { message?: unknown } }).error;
    if (typeof error?.message === 'string') {
      detail = ` ${error.message}`;
    }
  } catch {
    detail = '';
  }
  if (status === 401) {
    return `${what} was refused (401): the key is not valid.${detail}`;
  }
  if (status === 403) {
    return `${what} was refused (403): the key may not read this.${detail}`;
  }
  if (status === 404) {
    return `${what} found nothing there (404).${detail}`;
  }
  if (status === 429) {
    return `${what} was asked too often (429); it is asked again later.${detail}`;
  }
  return `${what} answered ${status}.${detail}`;
}

/** Asks Anthropic, and answers what it said as JSON; `what` names the source in a refusal. */
export async function askJson(
  ask: Ask,
  path: string,
  headers: Record<string, string>,
  what: string,
  init?: { method?: string; body?: unknown },
): Promise<unknown> {
  let answer: Response;
  try {
    answer = await ask(ANTHROPIC + path, {
      method: init?.method ?? 'GET',
      headers: { ...headers, ...(init?.body !== undefined ? { 'content-type': 'application/json' } : {}) },
      ...(init?.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    });
  } catch (error) {
    throw new Error(`${what} could not be reached: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error,
    });
  }
  const said = await answer.text();
  if (!answer.ok) {
    throw new Error(refusalOf(answer.status, said, what));
  }
  try {
    return said ? (JSON.parse(said) as unknown) : {};
  } catch {
    throw new Error(`${what} answered something that is no JSON.`);
  }
}

/** Opens a stream of server-sent events, as a Managed Agents session tells what happens in it. */
export function askStream(
  ask: Ask,
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<Response> {
  return ask(ANTHROPIC + path, { headers: { ...headers, accept: 'text/event-stream' }, signal });
}

/** A query of a path, from its parameters; a list is said as name[]=value for each of its values. */
export function queryOf(parameters: Record<string, string | readonly string[] | number | undefined>): string {
  const said: string[] = [];
  for (const [name, value] of Object.entries(parameters)) {
    if (value === undefined || value === '') {
      continue;
    }
    if (typeof value === 'object') {
      for (const one of value) {
        said.push(`${encodeURIComponent(name)}[]=${encodeURIComponent(one)}`);
      }
    } else {
      said.push(`${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`);
    }
  }
  return said.length ? `?${said.join('&')}` : '';
}
