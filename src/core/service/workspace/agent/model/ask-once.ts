/* Asks a model once, and says in words why it did not answer. */
import { API_NAMES, type Dialect, type ModelFunction, type ModelSettings, dialectOf, requestOf } from '../model';
import type { AgentToolAnswer } from '../tools';
import { Gathered } from './gathered';
import type { Conversation } from '../../../../storage/gen/adp/storage/v1/agent_pb';
import { said } from './answers';
import { requested } from '../../../../network';

/* the most bytes of files one answer of a model is sent, all its requests holding them: Anthropic's takes 32 MB, which
   they are a third larger in as text */
const MOST_SHOWN = 20 * 1024 * 1024;
/* whether the API and the model take a file in what a function answered: Gemini's do from the third generation on, and the
   chat completions other servers copy take words alone */
const takesFiles = (dialect: Dialect, model: string): boolean =>
  dialect === 'anthropic' ||
  dialect === 'responses' ||
  (dialect === 'gemini' && Number(/gemini-(\d+)/.exec(model)?.[1] ?? 0) >= 3);
/* an answer as the model can be sent it: with its file, or with words that say why not */
export function sendable(answer: AgentToolAnswer, api: Dialect, model: string, shown: number): AgentToolAnswer {
  const { file, ...words } = answer;
  if (!file) {
    return answer;
  }
  const why = !takesFiles(api, model)
    ? `${model} is not sent files`
    : shown + file.bytes.length > MOST_SHOWN
      ? 'too much was shown in this answer already'
      : '';
  return why
    ? { ...words, said: `"${file.name}" is not shown, as ${why}: read its words instead.`, failed: true }
    : answer;
}

/* what a call that came broken is answered */
export const BROKEN =
  'This call was not run: it came cut off, before its arguments were whole (the answer reached the length it may have). Make it again, and make fewer calls in one answer.';
/* what a model is told that stopped without a word, or was cut off, where it called no function */
export const SILENT =
  'You stopped without saying anything and without calling a function. Go on: do what was asked, with the functions where it changes a document, then say in words what you did, or why you cannot.';
export const CUT_OFF =
  'Your answer was cut off: it reached the length it may have. Go on from where it stopped, in shorter steps.';

/* What one request answered: what it gathered, or why it failed, with the words that came before it did. */
type Asked = { gathered: Gathered } | { failed: string; text: string };

/* One request to a model: what it said so far is told to partial as it comes, and a server that answers at once is
   read whole. It ends where nothing came for timeoutMs (FR-011). */
export async function askOnce(
  settings: ModelSettings,
  system: string,
  conversation: Conversation,
  offered: readonly ModelFunction[],
  exchanged: readonly unknown[],
  partial: (text: string) => void,
  timeoutMs: number,
  container: string,
  /* whether OpenAI's Responses API is still asked for the model's reasoning: a model that refuses it is asked again
     without, and so for the rest of the answer */
  asks: { reasoning: boolean; stop?: AbortSignal | undefined },
): Promise<Asked> {
  const { url, headers, body } = requestOf(
    settings,
    system,
    conversation,
    true,
    offered,
    exchanged,
    container,
    asks.reasoning,
  );
  const gathered = new Gathered(dialectOf(settings));
  const failed = (why: string): Asked => ({ failed: why, text: '' });
  /* the request ends where nothing came for a while: the time starts again with every part that comes */
  const quiet = new AbortController();
  let timer = setTimeout(() => {
    quiet.abort();
  }, timeoutMs);
  /* the person stopped the answer: the request ends with it */
  const stopped = (): void => {
    quiet.abort();
  };
  if (asks.stop?.aborted) {
    quiet.abort();
  }
  asks.stop?.addEventListener('abort', stopped);
  const heard = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      quiet.abort();
    }, timeoutMs);
  };
  try {
    let response: Response;
    try {
      response = await requested(url, { method: 'POST', headers, body: JSON.stringify(body), signal: quiet.signal });
    } catch (error) {
      if (quiet.signal.aborted) {
        return failed(`${settings.model} did not answer within ${secondsOf(timeoutMs)}.`);
      }
      const host = new URL(url).host;
      const cause = error instanceof Error ? (error.cause instanceof Error ? error.cause.message : error.message) : '';
      return failed(`${host} could not be reached: ${said(cause || String(error), settings.key)}`);
    }
    heard();
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      if (
        response.status === 400 &&
        asks.reasoning &&
        dialectOf(settings) === 'responses' &&
        /encrypted[ _]content|reasoning\.encrypted|\binclude\b/i.test(text)
      ) {
        clearTimeout(timer);
        asks.reasoning = false;
        return await askOnce(settings, system, conversation, offered, exchanged, partial, timeoutMs, container, asks);
      }
      return failed(
        `${API_NAMES[settings.api]} answered ${response.status}${text ? `: ${said(text, settings.key)}` : ''}`,
      );
    }
    if (!(response.headers.get('content-type') ?? '').includes('text/event-stream') || !response.body) {
      const text = await response.text();
      let answered: unknown;
      try {
        answered = JSON.parse(text);
      } catch {
        return failed(`${API_NAMES[settings.api]} answered with what is not JSON.`);
      }
      gathered.whole(answered);
      return { gathered };
    }
    /* server-sent events: a line "data: {...}" each, ended by an empty line */
    let buffer = '';
    const decoder = new TextDecoder();
    const reader = response.body.getReader();
    const take = (line: string): void => {
      if (!line.startsWith('data:')) {
        return;
      }
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') {
        return;
      }
      let event: unknown;
      try {
        event = JSON.parse(data);
      } catch {
        return;
      }
      if (gathered.event(event)) {
        partial(gathered.text);
      }
    };
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        heard();
        buffer += decoder.decode(value, { stream: true });
        for (let at = buffer.indexOf('\n'); at >= 0; at = buffer.indexOf('\n')) {
          take(buffer.slice(0, at).replace(/\r$/, ''));
          buffer = buffer.slice(at + 1);
        }
      }
      take(buffer.trim());
    } catch (error) {
      const why = quiet.signal.aborted
        ? `${settings.model} stopped answering for ${secondsOf(timeoutMs)}.`
        : said(error instanceof Error ? error.message : String(error), settings.key);
      return { failed: why, text: gathered.text };
    }
    return { gathered };
  } finally {
    clearTimeout(timer);
    asks.stop?.removeEventListener('abort', stopped);
  }
}

/* a time in whole seconds, in words */
const secondsOf = (ms: number): string => {
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  return `${seconds} second${seconds === 1 ? '' : 's'}`;
};
