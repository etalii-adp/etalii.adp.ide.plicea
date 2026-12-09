/* Option A (etalii.adp spec 115, T003): Plicea asks a model through its API, with the whole conversation, and gives
   what it answers. The four APIs of spec 114: Anthropic Messages, OpenAI, Google Gemini and OpenAI-compatible (Ollama,
   LM Studio, vLLM, ...). The address is the one that was set, and nothing else: no address is assumed (FR-008). The key
   goes only to that address, as the API takes it, and never into an answer: what a server says back is cut short and
   has the key taken out. No tool is offered to the model (FR-017). */
import { Author, type Conversation } from '../../../storage/gen/adp/storage/v1/agent_pb';
import type { Answer } from './conversations';

export type ModelApi = 'anthropic' | 'openai' | 'gemini' | 'openai-compatible';
export interface ModelSettings {
  api: ModelApi;
  endpoint: string;
  model: string;
  /* empty where none is set: only an OpenAI-compatible server is asked without one */
  key: string;
}
/* the words of the APIs, as an answer's steps say them */
export const API_NAMES: Record<ModelApi, string> = {
  anthropic: 'Anthropic Messages',
  openai: 'OpenAI',
  gemini: 'Google Gemini',
  'openai-compatible': 'an OpenAI-compatible API',
};
/* how long a model may be silent before its answer is given up (FR-011), and how many words it may answer with */
export const MODEL_MS = 120_000;
const MAX_TOKENS = 4096;
/* how much of what a server says back an answer shows */
const SAID = 300;

/** One turn of the conversation as a model is sent it. */
interface Turn {
  role: 'user' | 'assistant';
  text: string;
}
const turnsOf = (conversation: Conversation): Turn[] =>
  conversation.messages
    .filter(message => message.text.trim())
    .map(message => ({ role: message.author === Author.USER ? 'user' : 'assistant', text: message.text }));

/* an address with the path of the API added, where it does not end with it already: the address of the server, or of
   its version (".../v1"), is what people copy, and both are taken */
function addressOf(base: string, version: string, path: string): string {
  const trimmed = base.replace(/\/+$/, '');
  if (trimmed.endsWith(path)) return trimmed;
  return (trimmed.endsWith(version) ? trimmed : trimmed + version) + path;
}

/* Gemini's address: the method is named in it, the one that answers as it goes where the answer is streamed */
function geminiAddress(settings: ModelSettings, stream: boolean): string {
  const method = stream ? ':streamGenerateContent' : ':generateContent';
  const named = /:(stream)?[gG]enerateContent/.test(settings.endpoint)
    ? settings.endpoint.replace(/:(stream)?[gG]enerateContent/, method)
    : addressOf(settings.endpoint, '/v1beta', `/models/${encodeURIComponent(settings.model)}${method}`);
  if (!stream || /[?&]alt=sse/.test(named)) return named;
  return named + (named.includes('?') ? '&' : '?') + 'alt=sse';
}

/** What a request to a model is: its address, its headers and its body. */
export function requestOf(
  settings: ModelSettings,
  system: string,
  conversation: Conversation,
  stream = true,
): { url: string; headers: Record<string, string>; body: unknown } {
  const turns = turnsOf(conversation);
  const json = { 'content-type': 'application/json' };
  switch (settings.api) {
    case 'anthropic':
      return {
        url: addressOf(settings.endpoint, '/v1', '/messages'),
        headers: { ...json, 'x-api-key': settings.key, 'anthropic-version': '2023-06-01' },
        body: {
          model: settings.model,
          max_tokens: MAX_TOKENS,
          ...(stream ? { stream: true } : {}),
          system,
          messages: turns.map(turn => ({ role: turn.role, content: turn.text })),
        },
      };
    case 'gemini':
      return {
        url: geminiAddress(settings, stream),
        headers: { ...json, 'x-goog-api-key': settings.key },
        body: {
          systemInstruction: { parts: [{ text: system }] },
          contents: turns.map(turn => ({
            role: turn.role === 'user' ? 'user' : 'model',
            parts: [{ text: turn.text }],
          })),
        },
      };
    case 'openai':
    case 'openai-compatible':
      return {
        url: addressOf(settings.endpoint, '/v1', '/chat/completions'),
        headers: { ...json, ...(settings.key ? { authorization: `Bearer ${settings.key}` } : {}) },
        body: {
          model: settings.model,
          ...(stream ? { stream: true } : {}),
          messages: [
            { role: 'system', content: system },
            ...turns.map(turn => ({ role: turn.role, content: turn.text })),
          ],
        },
      };
  }
}

/* the text of what a model answered, in the form its API answers in */
export function textOf(api: ModelApi, answered: unknown): string {
  const kept = answered as {
    content?: { type?: string; text?: string }[];
    choices?: { message?: { content?: string | null } }[];
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  if (api === 'anthropic')
    return (kept.content ?? [])
      .filter(part => part.type === 'text' && typeof part.text === 'string')
      .map(part => part.text!)
      .join('');
  if (api === 'gemini')
    return (kept.candidates?.[0]?.content?.parts ?? [])
      .map(part => (typeof part.text === 'string' ? part.text : ''))
      .join('');
  const content = kept.choices?.[0]?.message?.content;
  return typeof content === 'string' ? content : '';
}

/* what a server said back, in a few words, without the key */
function said(text: string, key: string): string {
  let words = text;
  try {
    const kept = JSON.parse(text) as { error?: { message?: string } | string; message?: string };
    words = typeof kept.error === 'string' ? kept.error : (kept.error?.message ?? kept.message ?? text);
  } catch {
    /* not JSON: the words as they are */
  }
  if (key) words = words.split(key).join('…');
  words = words.replace(/\s+/g, ' ').trim();
  return words.length > SAID ? words.slice(0, SAID) + '…' : words;
}

/* what one event of a streamed answer adds to its text, in the form its API streams in; an error it reports is thrown */
export function deltaOf(api: ModelApi, event: unknown): string {
  const kept = event as {
    type?: string;
    delta?: { type?: string; text?: string };
    error?: { message?: string };
    choices?: { delta?: { content?: string | null } }[];
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  if (kept.error) throw new Error(kept.error.message ?? 'The model reported an error.');
  if (api === 'anthropic')
    return kept.type === 'content_block_delta' && kept.delta?.type === 'text_delta' ? (kept.delta.text ?? '') : '';
  if (api === 'gemini') return textOf(api, event);
  const content = kept.choices?.[0]?.delta?.content;
  return typeof content === 'string' ? content : '';
}

/** Asks a model, with the conversation as it is with the question in it, and gives its answer. Where the server
    streams it, what it said so far is told to partial as it comes; a server that answers at once is read whole. A
    request ends where nothing came for timeoutMs (FR-011). */
export async function askModel(
  settings: ModelSettings,
  system: string,
  conversation: Conversation,
  partial: (text: string, steps: readonly string[]) => void = () => {},
  timeoutMs = MODEL_MS,
): Promise<Answer> {
  const { url, headers, body } = requestOf(settings, system, conversation);
  const steps = [`Asked ${settings.model} through ${API_NAMES[settings.api]}`];
  const failed = (text: string): Answer => ({ text, itemIds: [], steps });
  /* the request ends where nothing came for a while: the time starts again with every part that comes */
  const quiet = new AbortController();
  let timer = setTimeout(() => quiet.abort(), timeoutMs);
  const heard = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => quiet.abort(), timeoutMs);
  };
  const silent = `${settings.model} did not answer within ${secondsOf(timeoutMs)}.`;
  try {
    let response: Response;
    try {
      response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: quiet.signal });
    } catch (error) {
      if (quiet.signal.aborted) return failed(silent);
      const host = new URL(url).host;
      const cause = error instanceof Error ? (error.cause instanceof Error ? error.cause.message : error.message) : '';
      return failed(`${host} could not be reached: ${said(cause || String(error), settings.key)}`);
    }
    heard();
    if (!response.ok) {
      const text = await response.text().catch(() => '');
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
      const words = textOf(settings.api, answered).trim();
      return { text: words || `${settings.model} answered without words.`, itemIds: [], steps };
    }
    /* server-sent events: a line "data: {...}" each, ended by an empty line */
    let words = '';
    let buffer = '';
    const decoder = new TextDecoder();
    const reader = response.body.getReader();
    const take = (line: string): void => {
      if (!line.startsWith('data:')) return;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') return;
      let event: unknown;
      try {
        event = JSON.parse(data);
      } catch {
        return;
      }
      const added = deltaOf(settings.api, event);
      if (added) {
        words += added;
        partial(words, steps);
      }
    };
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        heard();
        buffer += decoder.decode(value, { stream: true });
        let at: number;
        while ((at = buffer.indexOf('\n')) >= 0) {
          take(buffer.slice(0, at).replace(/\r$/, ''));
          buffer = buffer.slice(at + 1);
        }
      }
      take(buffer.trim());
    } catch (error) {
      const why = quiet.signal.aborted
        ? `${settings.model} stopped answering for ${secondsOf(timeoutMs)}.`
        : said(error instanceof Error ? error.message : String(error), settings.key);
      return { text: words ? `${words}\n\n(${why})` : why, itemIds: [], steps };
    }
    return { text: words.trim() || `${settings.model} answered without words.`, itemIds: [], steps };
  } finally {
    clearTimeout(timer);
  }
}

/* a time in whole seconds, in words */
const secondsOf = (ms: number): string => {
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  return `${seconds} second${seconds === 1 ? '' : 's'}`;
};
