/* Option A (etalii.adp spec 115, T003): Plicea asks a model through its API, with the whole conversation, and gives
   what it answers. The four APIs of spec 114: Anthropic Messages, OpenAI, Google Gemini and OpenAI-compatible (Ollama,
   LM Studio, vLLM, ...). The address is the one that was set, and nothing else: no address is assumed (FR-008). The key
   goes only to that address, as the API takes it, and never into an answer: what a server says back is cut short and
   has the key taken out. The functions of Plicea (tools.ts) are offered where they are given: an experiment beyond
   FR-017. */
import { Author, type Conversation } from '../../../storage/gen/adp/storage/v1/agent_pb';
import type { Answer } from './conversations';
import type { AgentParameters } from '../../../../tools/service/agent';
import type { AgentToolAnswer } from './tools';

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

/** What a request to a model is: its address, its headers and its body. The functions offered, and what was said and
    answered of them in this answer so far (exchanged, in the API's own form), go with it where there are any. */
export function requestOf(
  settings: ModelSettings,
  system: string,
  conversation: Conversation,
  stream = true,
  offered: readonly ModelFunction[] = [],
  exchanged: readonly unknown[] = [],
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
          ...(offered.length
            ? {
                tools: offered.map(one => ({
                  name: one.name,
                  description: one.description,
                  input_schema: one.parameters,
                })),
              }
            : {}),
          messages: [...turns.map(turn => ({ role: turn.role, content: turn.text })), ...exchanged],
        },
      };
    case 'gemini':
      return {
        url: geminiAddress(settings, stream),
        headers: { ...json, 'x-goog-api-key': settings.key },
        body: {
          systemInstruction: { parts: [{ text: system }] },
          ...(offered.length
            ? {
                tools: [
                  {
                    /* Gemini takes no object without properties: a function that takes nothing says no parameters */
                    functionDeclarations: offered.map(one => ({
                      name: one.name,
                      description: one.description,
                      ...(Object.keys(one.parameters.properties).length ? { parameters: one.parameters } : {}),
                    })),
                  },
                ],
              }
            : {}),
          contents: [
            ...turns.map(turn => ({
              role: turn.role === 'user' ? 'user' : 'model',
              parts: [{ text: turn.text }],
            })),
            ...exchanged,
          ],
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
          ...(offered.length
            ? {
                tools: offered.map(one => ({
                  type: 'function',
                  function: { name: one.name, description: one.description, parameters: one.parameters },
                })),
              }
            : {}),
          messages: [
            { role: 'system', content: system },
            ...turns.map(turn => ({ role: turn.role, content: turn.text })),
            ...exchanged,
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

/** A function a model is offered: its name, what it does and what it takes. */
export interface ModelFunction {
  readonly name: string;
  readonly description: string;
  readonly parameters: AgentParameters;
}
/** A function a model called, with what it gave it. */
export interface ModelCall {
  readonly id: string;
  readonly name: string;
  readonly args: Record<string, unknown>;
}
/** The functions offered to a model, and how one of them is run. */
export interface ModelTools {
  readonly tools: readonly ModelFunction[];
  run(name: string, args: Readonly<Record<string, unknown>>): Promise<AgentToolAnswer>;
}
/* how many times a model may call functions in one answer before it is stopped */
export const MOST_ROUNDS = 16;

const argsOf = (text: string): Record<string, unknown> => {
  if (!text.trim()) return {};
  try {
    const read: unknown = JSON.parse(text);
    return typeof read === 'object' && read !== null && !Array.isArray(read) ? (read as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

/* What one request to a model answers, gathered from its events or from its whole answer: its words, the functions
   it called, and what it said as the API takes it back in the next request. */
class Gathered {
  text = '';
  private readonly blocks = new Map<number, { id: string; name: string; json: string }>();
  private readonly calls = new Map<number, { id: string; name: string; json: string }>();
  private readonly parts: unknown[] = [];
  constructor(private readonly api: ModelApi) {}

  /* one event of a streamed answer; answers the words it adds, and throws an error it reports */
  event(event: unknown): string {
    const added = deltaOf(this.api, event);
    const kept = event as {
      type?: string;
      index?: number;
      content_block?: { type?: string; id?: string; name?: string };
      delta?: { type?: string; partial_json?: string };
      choices?: {
        delta?: { tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string } }[] };
      }[];
      candidates?: { content?: { parts?: unknown[] } }[];
    };
    if (this.api === 'anthropic') {
      if (kept.type === 'content_block_start' && kept.content_block?.type === 'tool_use')
        this.blocks.set(kept.index ?? this.blocks.size, {
          id: kept.content_block.id ?? `call${this.blocks.size + 1}`,
          name: kept.content_block.name ?? '',
          json: '',
        });
      if (kept.type === 'content_block_delta' && kept.delta?.type === 'input_json_delta') {
        const block = this.blocks.get(kept.index ?? 0);
        if (block) block.json += kept.delta.partial_json ?? '';
      }
    } else if (this.api === 'gemini') this.parts.push(...(kept.candidates?.[0]?.content?.parts ?? []));
    else
      for (const call of kept.choices?.[0]?.delta?.tool_calls ?? []) {
        const at = call.index ?? 0;
        const found = this.calls.get(at) ?? { id: '', name: '', json: '' };
        if (call.id) found.id = call.id;
        if (call.function?.name) found.name += call.function.name;
        if (call.function?.arguments) found.json += call.function.arguments;
        this.calls.set(at, found);
      }
    this.text += added;
    return added;
  }

  /* an answer that came whole */
  whole(answered: unknown): void {
    this.text = textOf(this.api, answered);
    const kept = answered as {
      content?: { type?: string; id?: string; name?: string; input?: unknown }[];
      choices?: { message?: { tool_calls?: { id?: string; function?: { name?: string; arguments?: string } }[] } }[];
      candidates?: { content?: { parts?: unknown[] } }[];
    };
    if (this.api === 'anthropic')
      (kept.content ?? []).forEach((part, at) => {
        if (part.type === 'tool_use')
          this.blocks.set(at, {
            id: part.id ?? `call${at}`,
            name: part.name ?? '',
            json: JSON.stringify(part.input ?? {}),
          });
      });
    else if (this.api === 'gemini') this.parts.push(...(kept.candidates?.[0]?.content?.parts ?? []));
    else
      (kept.choices?.[0]?.message?.tool_calls ?? []).forEach((call, at) =>
        this.calls.set(at, {
          id: call.id ?? `call${at}`,
          name: call.function?.name ?? '',
          json: call.function?.arguments ?? '',
        }),
      );
  }

  /* the functions it called */
  called(): ModelCall[] {
    if (this.api === 'anthropic')
      return [...this.blocks.values()].map(one => ({ id: one.id, name: one.name, args: argsOf(one.json) }));
    if (this.api === 'gemini')
      return this.parts.flatMap((part, at) => {
        const call = (part as { functionCall?: { id?: string; name?: string; args?: Record<string, unknown> } })
          .functionCall;
        return call ? [{ id: call.id ?? `call${at}`, name: call.name ?? '', args: call.args ?? {} }] : [];
      });
    return [...this.calls.values()].map((one, at) => ({
      id: one.id || `call${at}`,
      name: one.name,
      args: argsOf(one.json),
    }));
  }

  /* what it said and what the functions answered, as the next request takes them back */
  exchanged(calls: readonly ModelCall[], answers: readonly AgentToolAnswer[]): unknown[] {
    if (this.api === 'anthropic')
      return [
        {
          role: 'assistant',
          content: [
            ...(this.text ? [{ type: 'text', text: this.text }] : []),
            ...calls.map(call => ({ type: 'tool_use', id: call.id, name: call.name, input: call.args })),
          ],
        },
        {
          role: 'user',
          content: calls.map((call, at) => ({
            type: 'tool_result',
            tool_use_id: call.id,
            content: answers[at].said,
            ...(answers[at].failed ? { is_error: true } : {}),
          })),
        },
      ];
    if (this.api === 'gemini')
      return [
        { role: 'model', parts: this.parts },
        {
          role: 'user',
          parts: calls.map((call, at) => ({
            functionResponse: {
              name: call.name,
              ...(call.id.startsWith('call') ? {} : { id: call.id }),
              response: answers[at].failed ? { error: answers[at].said } : { result: answers[at].said },
            },
          })),
        },
      ];
    return [
      {
        role: 'assistant',
        content: this.text || null,
        tool_calls: calls.map(call => ({
          id: call.id,
          type: 'function',
          function: { name: call.name, arguments: JSON.stringify(call.args) },
        })),
      },
      ...calls.map((call, at) => ({ role: 'tool', tool_call_id: call.id, content: answers[at].said })),
    ];
  }
}

/* What one request answered: what it gathered, or why it failed, with the words that came before it did. */
type Asked = { gathered: Gathered } | { failed: string; text: string };

/* One request to a model: what it said so far is told to partial as it comes, and a server that answers at once is
   read whole. It ends where nothing came for timeoutMs (FR-011). */
async function askOnce(
  settings: ModelSettings,
  system: string,
  conversation: Conversation,
  offered: readonly ModelFunction[],
  exchanged: readonly unknown[],
  partial: (text: string) => void,
  timeoutMs: number,
): Promise<Asked> {
  const { url, headers, body } = requestOf(settings, system, conversation, true, offered, exchanged);
  const gathered = new Gathered(settings.api);
  const failed = (why: string): Asked => ({ failed: why, text: '' });
  /* the request ends where nothing came for a while: the time starts again with every part that comes */
  const quiet = new AbortController();
  let timer = setTimeout(() => quiet.abort(), timeoutMs);
  const heard = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => quiet.abort(), timeoutMs);
  };
  try {
    let response: Response;
    try {
      response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: quiet.signal });
    } catch (error) {
      if (quiet.signal.aborted) return failed(`${settings.model} did not answer within ${secondsOf(timeoutMs)}.`);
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
      gathered.whole(answered);
      return { gathered };
    }
    /* server-sent events: a line "data: {...}" each, ended by an empty line */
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
      if (gathered.event(event)) partial(gathered.text);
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
      return { failed: why, text: gathered.text };
    }
    return { gathered };
  } finally {
    clearTimeout(timer);
  }
}

/* words said after words said before, a paragraph apart */
const after = (before: string, text: string): string => (before && text ? `${before}\n\n${text}` : before || text);

/** Asks a model, with the conversation as it is with the question in it, and gives its answer. Where the server
    streams it, what it said so far is told to partial as it comes. Where functions are offered, each one the model
    calls is run, and the model is asked again with what it answered, until it answers in words alone. */
export async function askModel(
  settings: ModelSettings,
  system: string,
  conversation: Conversation,
  partial: (text: string, steps: readonly string[]) => void = () => {},
  timeoutMs = MODEL_MS,
  tools?: ModelTools,
): Promise<Answer> {
  const steps = [`Asked ${settings.model} through ${API_NAMES[settings.api]}`];
  const itemIds = new Set<string>();
  const exchanged: unknown[] = [];
  let words = '';
  for (let round = 1; ; round++) {
    const asked = await askOnce(
      settings,
      system,
      conversation,
      tools?.tools ?? [],
      exchanged,
      text => partial(after(words, text), steps),
      timeoutMs,
    );
    if ('failed' in asked) {
      const so = after(words, asked.text.trim());
      return { text: so ? `${so}\n\n(${asked.failed})` : asked.failed, itemIds: [...itemIds], steps };
    }
    const { gathered } = asked;
    words = after(words, gathered.text.trim());
    const calls = tools ? gathered.called() : [];
    if (!calls.length) break;
    if (round > MOST_ROUNDS) {
      words = after(words, `(Stopped: ${settings.model} called functions ${MOST_ROUNDS} times in one answer.)`);
      break;
    }
    const answers: AgentToolAnswer[] = [];
    for (const call of calls) {
      const answer = await tools!.run(call.name, call.args);
      answers.push(answer);
      for (const id of answer.changed ?? []) itemIds.add(id);
      steps.push(
        answer.failed ? `${call.name} was refused: ${cut(answer.said, 120)}` : (answer.step ?? `Called ${call.name}`),
      );
      partial(words, steps);
    }
    exchanged.push(...gathered.exchanged(calls, answers));
  }
  return { text: words || `${settings.model} answered without words.`, itemIds: [...itemIds], steps };
}

const cut = (text: string, most: number): string => (text.length > most ? text.slice(0, most) + '…' : text);

/* a time in whole seconds, in words */
const secondsOf = (ms: number): string => {
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  return `${seconds} second${seconds === 1 ? '' : 's'}`;
};
