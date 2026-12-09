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
/* how long a model may take to answer (FR-011), and how many words it may answer with */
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

/** What a request to a model is: its address, its headers and its body. */
export function requestOf(
  settings: ModelSettings,
  system: string,
  conversation: Conversation,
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
          system,
          messages: turns.map(turn => ({ role: turn.role, content: turn.text })),
        },
      };
    case 'gemini':
      return {
        url: settings.endpoint.includes(':generateContent')
          ? settings.endpoint
          : addressOf(settings.endpoint, '/v1beta', `/models/${encodeURIComponent(settings.model)}:generateContent`),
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

/** Asks a model, with the conversation as it is with the question in it, and gives its answer. */
export async function askModel(
  settings: ModelSettings,
  system: string,
  conversation: Conversation,
  timeoutMs = MODEL_MS,
): Promise<Answer> {
  const { url, headers, body } = requestOf(settings, system, conversation);
  const steps = [`Asked ${settings.model} through ${API_NAMES[settings.api]}`];
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    const host = new URL(url).host;
    return {
      text: timedOut
        ? `${settings.model} did not answer within ${secondsOf(timeoutMs)}.`
        : `${host} could not be reached: ${said(error instanceof Error ? (error.cause instanceof Error ? error.cause.message : error.message) : String(error), settings.key)}`,
      itemIds: [],
      steps,
    };
  }
  const text = await response.text();
  if (!response.ok)
    return {
      text: `${API_NAMES[settings.api]} answered ${response.status}${text ? `: ${said(text, settings.key)}` : ''}`,
      itemIds: [],
      steps,
    };
  let answered: unknown;
  try {
    answered = JSON.parse(text);
  } catch {
    return { text: `${API_NAMES[settings.api]} answered with what is not JSON.`, itemIds: [], steps };
  }
  const words = textOf(settings.api, answered).trim();
  return { text: words || `${settings.model} answered without words.`, itemIds: [], steps };
}

/* a time in whole seconds, in words */
const secondsOf = (ms: number): string => {
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  return `${seconds} second${seconds === 1 ? '' : 's'}`;
};
