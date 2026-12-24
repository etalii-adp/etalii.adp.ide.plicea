/* Option A (etalii.adp spec 115, T003): Plicea asks a model through its API, with the whole conversation, and gives
   what it answers. The four APIs of spec 114: Anthropic Messages, OpenAI, Google Gemini and OpenAI-compatible (Ollama,
   LM Studio, vLLM, ...). The address is the one that was set, and nothing else: no address is assumed (FR-008). The key
   goes only to that address, as the API takes it, and never into an answer: what a server says back is cut short and
   has the key taken out. The functions of Plicea (tools.ts) are offered where they are given: an experiment beyond
   FR-017. */
import { timingSafeEqual } from 'node:crypto';
import { Author, type Conversation } from '../../../storage/gen/adp/storage/v1/agent_pb';
import type { Answer } from './conversations';
import type { AgentParameters } from '../../../platform/service/agent';
import type { AgentToolAnswer } from './tools';
import { DOWNLOAD_CHECK, downloadsOf, logUnchecked, uncheckedOf, uncheckedSaid } from './downloads';
import { base64Of } from '../../../platform/base64';
import { present } from '../../../platform/present';

export type ModelApi = 'anthropic' | 'openai' | 'gemini' | 'openai-compatible';
/* the tools Anthropic runs on its own servers that a model may use where the API is Anthropic Messages */
export type ServerTool = 'web_search' | 'web_fetch' | 'code_execution';
export interface ModelSettings {
  api: ModelApi;
  endpoint: string;
  model: string;
  /* empty where none is set: only an OpenAI-compatible server is asked without one */
  key: string;
  /* the server tools that are switched on, used with Anthropic Messages alone */
  serverTools?: readonly ServerTool[];
  /* whether the functions of the tools other than the one of the document in focus are left out of what the model is
     shown, for it to find with Anthropic's tool search where it needs one: used with Anthropic Messages alone */
  deferTools?: boolean;
}

/* a model of Claude that takes no tool search (Claude 3, Claude Opus or Sonnet 4 and 4.1); a name Plicea does not know
   is taken as a newer one, which does */
const NO_TOOL_SEARCH = /^claude-(?:3[-.]|(?:opus|sonnet)-4(?:-[01])?(?:-\d{8}|@|$))/;
/** Whether a request leaves functions out of what the model is shown, for it to find with tool search: with Anthropic
    Messages, where it is switched on, the model takes tool search, and a function may be deferred. Plicea's own
    functions and those of the tool in focus are always shown, so that at least one is. */
export function defersTools(settings: ModelSettings, offered: readonly ModelFunction[]): boolean {
  return (
    settings.api === 'anthropic' &&
    !!settings.deferTools &&
    !NO_TOOL_SEARCH.test(settings.model) &&
    offered.some(one => one.deferrable) &&
    offered.some(one => !one.deferrable)
  );
}
/* the tool search Anthropic runs on its own servers: the model asks in words, and the functions it finds are shown to it */
const TOOL_SEARCH = { type: 'tool_search_tool_bm25_20251119', name: 'tool_search_tool_bm25' } as const;
/** What the model is told beside the system prompt where functions are deferred: that they are there to be found. */
export const DEFERRED_SAID =
  'The functions of the tools other than the one of the document in focus are not shown to you until you look for them: search for them with tool_search_tool_bm25 by what you want to do and the kind of document, such as "add a node to a mind map", before you say you cannot do something.';

/* a model of Claude older than 4.6 (Claude 3, Claude Opus or Sonnet 4 to 4.5, Claude Haiku 4.5), which takes only the
   first versions of the web tools; a name Plicea does not know is taken as a newer one */
const OLDER_CLAUDE = /^claude-(?:3[-.]|(?:opus|sonnet|haiku)-[34](?:-[0-5])?(?:-\d{8}|@|$))/;
/** The server tools that are switched on, as Anthropic Messages takes them, at the newest version the model takes:
    the web tools of 2026-03-18 filter what they read with code of their own, from Claude 4.6 on. */
export function serverToolsOf(model: string, on: readonly ServerTool[]): Array<Record<string, unknown>> {
  const older = OLDER_CLAUDE.test(model);
  const versions: Record<ServerTool, string> = {
    web_search: older ? 'web_search_20250305' : 'web_search_20260318',
    web_fetch: older ? 'web_fetch_20250910' : 'web_fetch_20260318',
    code_execution: older ? 'code_execution_20250825' : 'code_execution_20260521',
  };
  return (['web_search', 'web_fetch', 'code_execution'] as const)
    .filter(tool => on.includes(tool))
    .map(tool => ({ type: versions[tool], name: tool }));
}
/* the words of the APIs, as an answer's steps say them */
export const API_NAMES: Record<ModelApi, string> = {
  anthropic: 'Anthropic Messages',
  openai: 'OpenAI',
  gemini: 'Google Gemini',
  'openai-compatible': 'an OpenAI-compatible API',
};
/** How a request to a model is put and its answer read. OpenAI is asked through its Responses API, which takes functions
    together with a model's reasoning: its chat completions refuse functions where a model reasons, as gpt-6-luna does.
    An address that names /chat/completions is asked there, and the OpenAI-compatible servers, most of which have no
    Responses API, are asked through chat completions unless their address names /responses. */
export type Dialect = 'anthropic' | 'gemini' | 'chat' | 'responses';
/* How to speak to a model, from the settings: Anthropic's or Gemini's API, or the OpenAI dialect the endpoint takes. */
export function dialectOf(settings: Pick<ModelSettings, 'api' | 'endpoint'>): Dialect {
  if (settings.api === 'anthropic' || settings.api === 'gemini') {
    return settings.api;
  }
  const path = settings.endpoint.replace(/[?#].*/, '').replace(/(?<!\/)\/+$/, '');
  if (path.endsWith('/responses')) {
    return 'responses';
  }
  if (path.endsWith('/chat/completions')) {
    return 'chat';
  }
  return settings.api === 'openai' ? 'responses' : 'chat';
}
/* what OpenAI's Responses API is asked to give back of a model's reasoning, which it keeps nothing of (store is
   false): the reasoning encrypted, to be given back with what the functions answered */
const RESPONSES_INCLUDE = ['reasoning.encrypted_content'];

/* how long a model may be silent before its answer is given up (FR-011), and how many words it may answer with: a
   model that thinks before it answers (as Claude's do unless told not to) spends its thinking from the same allowance,
   so it is ample, lest an answer end in the thinking, before a word or a whole call */
export const MODEL_MS = 120_000;
export const MAX_TOKENS = 32_000;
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
  const trimmed = base.replace(/(?<!\/)\/+$/, '');
  if (trimmed.endsWith(path)) {
    return trimmed;
  }
  return (trimmed.endsWith(version) ? trimmed : trimmed + version) + path;
}

/* Gemini's address: the method is named in it, the one that answers as it goes where the answer is streamed */
function geminiAddress(settings: ModelSettings, stream: boolean): string {
  const method = stream ? ':streamGenerateContent' : ':generateContent';
  const named = /:(stream)?[gG]enerateContent/.test(settings.endpoint)
    ? settings.endpoint.replace(/:(stream)?[gG]enerateContent/, method)
    : addressOf(settings.endpoint, '/v1beta', `/models/${encodeURIComponent(settings.model)}${method}`);
  if (!stream || /[?&]alt=sse/.test(named)) {
    return named;
  }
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
  /* the sandbox Anthropic ran code in earlier in this answer, which it goes on in */
  container = '',
  /* whether OpenAI's Responses API is asked for the model's reasoning, encrypted: a model that does not reason may
     refuse it, and is asked again without */
  reasoning = true,
): { url: string; headers: Record<string, string>; body: unknown } {
  const turns = turnsOf(conversation);
  const json = { 'content-type': 'application/json' };
  switch (settings.api) {
    case 'anthropic': {
      const server = serverToolsOf(settings.model, settings.serverTools ?? []);
      const defer = defersTools(settings, offered);
      return {
        url: addressOf(settings.endpoint, '/v1', '/messages'),
        headers: { ...json, 'x-api-key': settings.key, 'anthropic-version': '2023-06-01' },
        body: {
          model: settings.model,
          max_tokens: MAX_TOKENS,
          ...(stream ? { stream: true } : {}),
          system: defer ? `${system}\n\n${DEFERRED_SAID}` : system,
          ...(offered.length || server.length
            ? {
                tools: [
                  ...(defer ? [TOOL_SEARCH] : []),
                  ...offered.map(one => ({
                    name: one.name,
                    description: one.description,
                    input_schema: one.parameters,
                    ...(defer && one.deferrable ? { defer_loading: true } : {}),
                  })),
                  ...server,
                ],
              }
            : {}),
          ...(container ? { container } : {}),
          messages: [...turns.map(turn => ({ role: turn.role, content: turn.text })), ...exchanged],
        },
      };
    }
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
      if (dialectOf(settings) === 'responses') {
        return {
          url: addressOf(settings.endpoint, '/v1', '/responses'),
          headers: { ...json, ...(settings.key ? { authorization: `Bearer ${settings.key}` } : {}) },
          body: {
            model: settings.model,
            ...(stream ? { stream: true } : {}),
            store: false,
            ...(reasoning ? { include: RESPONSES_INCLUDE } : {}),
            max_output_tokens: MAX_TOKENS,
            instructions: system,
            ...(offered.length
              ? {
                  tools: offered.map(one => ({
                    type: 'function',
                    name: one.name,
                    description: one.description,
                    parameters: one.parameters,
                    /* Plicea holds every argument to its parameters itself (tools.ts): the schemas are not written to
                       the strict form the API would otherwise ask of them */
                    strict: false,
                  })),
                }
              : {}),
            input: [...turns.map(turn => ({ role: turn.role, content: turn.text })), ...exchanged],
          },
        };
      }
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

/* Whether an answer is in the form of an API. The names are no secret, but Aikido asks for a comparison whose time tells
   nothing wherever a key may be near (ts_node_timing_attack; Peter, 2026-12-23). */
function isDialect(api: Dialect, name: Dialect): boolean {
  const [given, wanted] = [Buffer.from(api), Buffer.from(name)];
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

/* the text of what a model answered, in the form its API answers in */
export function textOf(api: Dialect, answered: unknown): string {
  const kept = answered as {
    output?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
    content?: Array<{ type?: string; text?: string }>;
    choices?: Array<{ message?: { content?: string | null } }>;
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  if (isDialect(api, 'anthropic')) {
    return (kept.content ?? [])
      .filter(part => part.type === 'text' && typeof part.text === 'string')
      .map(part => present(part.text, 'part.text'))
      .join('');
  }
  if (isDialect(api, 'gemini')) {
    return (kept.candidates?.[0]?.content?.parts ?? [])
      .map(part => (typeof part.text === 'string' ? part.text : ''))
      .join('');
  }
  if (isDialect(api, 'responses')) {
    return (kept.output ?? [])
      .filter(item => item.type === 'message')
      .flatMap(item => item.content ?? [])
      .filter(part => part.type === 'output_text' && typeof part.text === 'string')
      .map(part => present(part.text, 'part.text'))
      .join('');
  }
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
  if (key) {
    words = words.split(key).join('…');
  }
  words = words.replace(/\s+/g, ' ').trim();
  return words.length > SAID ? words.slice(0, SAID) + '…' : words;
}

/* what one event of a streamed answer adds to its text, in the form its API streams in; an error it reports is thrown */
export function deltaOf(api: Dialect, event: unknown): string {
  const kept = event as {
    type?: string;
    delta?: { type?: string; text?: string } | string;
    error?: { message?: string };
    message?: string;
    response?: { error?: { message?: string } | null };
    choices?: Array<{ delta?: { content?: string | null } }>;
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  if (kept.error) {
    throw new Error(kept.error.message ?? 'The model reported an error.');
  }
  if (isDialect(api, 'responses')) {
    /* the Responses API streams events of its own, an error among them */
    if (kept.type === 'error') {
      throw new Error(kept.message ?? 'The model reported an error.');
    }
    if (kept.type === 'response.failed') {
      throw new Error(kept.response?.error?.message ?? 'The model reported an error.');
    }
    return kept.type === 'response.output_text.delta' && typeof kept.delta === 'string' ? kept.delta : '';
  }
  if (typeof kept.delta === 'string') {
    return '';
  }
  if (isDialect(api, 'anthropic')) {
    return kept.type === 'content_block_delta' && kept.delta?.type === 'text_delta' ? (kept.delta.text ?? '') : '';
  }
  if (isDialect(api, 'gemini')) {
    return textOf(api, event);
  }
  const content = kept.choices?.[0]?.delta?.content;
  return typeof content === 'string' ? content : '';
}

/** A function a model is offered: its name, what it does and what it takes. */
export interface ModelFunction {
  readonly name: string;
  readonly description: string;
  readonly parameters: AgentParameters;
  /* a function the model may be left to find with tool search, rather than be shown, where the request defers */
  readonly deferrable?: boolean;
}
/** A function a model called, with what it gave it. */
export interface ModelCall {
  readonly id: string;
  readonly name: string;
  readonly args: Record<string, unknown>;
  /* a call that came cut off, or whose arguments are no JSON object: it is answered so, and not run */
  readonly broken?: boolean;
}
/** The functions offered to a model, and how one of them is run. */
export interface ModelTools {
  readonly tools: readonly ModelFunction[];
  run: (name: string, args: Readonly<Record<string, unknown>>) => Promise<AgentToolAnswer>;
}
/* how many times a model may call functions in one answer before it is stopped, and how many times a model that
   stopped without a word, or was cut off, is asked to go on */
export const MOST_ROUNDS = 16;
export const MOST_NUDGES = 2;

/* the arguments of a call, from their JSON; none where they are no JSON object */
const argsOf = (text: string): Record<string, unknown> | undefined => {
  if (!text.trim()) {
    return {};
  }
  try {
    const read: unknown = JSON.parse(text);
    return typeof read === 'object' && read !== null && !Array.isArray(read)
      ? (read as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
};
/* the reasons an API gives for an answer that ended at the length allowed */
const CUT = new Set(['max_tokens', 'length', 'MAX_TOKENS', 'max_output_tokens']);

/* one part of what Claude answered, kept as it came, to be given back as it was: its thinking with it (the API asks
   that it be given back unchanged with the answers of the functions) */
interface Block {
  type: string;
  text: string;
  signature: string;
  data: string;
  id: string;
  name: string;
  json: string;
  /* a block of a server tool (its call, and what it answered), given back as it came */
  raw?: Record<string, unknown>;
}
/* the blocks of Anthropic's server tools: their calls, and what they answered */
const SERVER_CALL = 'server_tool_use';
const isServerResult = (type: string): boolean => type.endsWith('_tool_result') && type !== 'tool_result';
const isServerBlock = (type: string): boolean => type === SERVER_CALL || isServerResult(type);
/* what a call of a server tool was given: streamed as JSON in parts, or whole where the answer came whole */
const serverInput = (one: Block): Record<string, unknown> =>
  (one.json ? argsOf(one.json) : undefined) ??
  (typeof one.raw?.input === 'object' && one.raw.input !== null ? (one.raw.input as Record<string, unknown>) : {});
/** A page a model's answer cites, as a web search found it. */
export interface Source {
  readonly url: string;
  readonly title: string;
}
const blockOf = (type: string, from: Partial<Block> = {}): Block => ({
  type,
  text: '',
  signature: '',
  data: '',
  id: '',
  name: '',
  json: '',
  ...from,
});

/* What one request to a model answers, gathered from its events or from its whole answer: its words, the functions
   it called, and what it said as the API takes it back in the next request. */
class Gathered {
  text = '';
  /* why the answer ended, in the API's words, where it says so */
  stopped = '';
  /* the sandbox Anthropic ran code in, where it did */
  container = '';
  /* the pages the answer cites, each once */
  readonly sources = new Map<string, Source>();
  private readonly blocks = new Map<number, Block>();
  private readonly calls = new Map<number, { id: string; name: string; json: string }>();
  private readonly parts: unknown[] = [];
  /* what OpenAI's Responses API answered, item by item, at the place of each in its output */
  private readonly items = new Map<number, Record<string, unknown>>();
  constructor(private readonly api: Dialect) {}

  /* whether the answer ended at the length allowed, before it was whole */
  get cut(): boolean {
    return CUT.has(this.stopped);
  }

  /* one event of a streamed answer; answers the words it adds, and throws an error it reports */
  event(event: unknown): string {
    const added = deltaOf(this.api, event);
    if (this.api === 'responses') {
      this.responseEvent(event);
      this.text += added;
      return added;
    }
    const kept = event as {
      type?: string;
      index?: number;
      content_block?: {
        type?: string;
        id?: string;
        name?: string;
        text?: string;
        thinking?: string;
        signature?: string;
        data?: string;
        citations?: unknown[];
      };
      delta?: {
        type?: string;
        text?: string;
        partial_json?: string;
        thinking?: string;
        signature?: string;
        stop_reason?: string | null;
        citation?: unknown;
        container?: { id?: string } | null;
      };
      message?: { container?: { id?: string } | null };
      choices?: Array<{
        finish_reason?: string | null;
        delta?: {
          tool_calls?: Array<{ index?: number; id?: string; function?: { name?: string; arguments?: string } }>;
        };
      }>;
      candidates?: Array<{ finishReason?: string; content?: { parts?: unknown[] } }>;
    };
    if (this.api === 'anthropic') {
      const at = kept.index ?? 0;
      if (kept.type === 'message_start' && kept.message?.container?.id) {
        this.container = kept.message.container.id;
      }
      if (kept.type === 'content_block_start' && kept.content_block) {
        const block = kept.content_block;
        for (const citation of block.citations ?? []) {
          this.cite(citation);
        }
        if (isServerBlock(block.type ?? '')) {
          this.blocks.set(
            at,
            blockOf(present(block.type, 'block.type'), { raw: { ...(block as Record<string, unknown>) } }),
          );
        } else {
          this.blocks.set(
            at,
            blockOf(block.type ?? 'text', {
              id: block.id ?? (block.type === 'tool_use' ? `call${at}` : ''),
              name: block.name ?? '',
              text: block.thinking ?? block.text ?? '',
              signature: block.signature ?? '',
              data: block.data ?? '',
            }),
          );
        }
      }
      if (kept.type === 'content_block_delta' && kept.delta) {
        /* a server that leaves out the start of a block of words still has its words kept */
        const block =
          this.blocks.get(at) ??
          (this.blocks.set(at, blockOf('text')), present(this.blocks.get(at), 'this.blocks.get(at)'));
        if (kept.delta.type === 'input_json_delta') {
          block.json += kept.delta.partial_json ?? '';
        }
        if (kept.delta.type === 'text_delta') {
          block.text += kept.delta.text ?? '';
        }
        if (kept.delta.type === 'thinking_delta') {
          block.text += kept.delta.thinking ?? '';
        }
        if (kept.delta.type === 'signature_delta') {
          block.signature += kept.delta.signature ?? '';
        }
        if (kept.delta.type === 'citations_delta') {
          this.cite(kept.delta.citation);
        }
      }
      if (kept.type === 'message_delta' && kept.delta?.stop_reason) {
        this.stopped = kept.delta.stop_reason;
      }
      if (kept.type === 'message_delta' && kept.delta?.container?.id) {
        this.container = kept.delta.container.id;
      }
    } else if (this.api === 'gemini') {
      this.parts.push(...(kept.candidates?.[0]?.content?.parts ?? []));
      if (kept.candidates?.[0]?.finishReason) {
        this.stopped = kept.candidates[0].finishReason;
      }
    } else {
      if (kept.choices?.[0]?.finish_reason) {
        this.stopped = kept.choices[0].finish_reason;
      }
      for (const call of kept.choices?.[0]?.delta?.tool_calls ?? []) {
        const at = call.index ?? 0;
        const found = this.calls.get(at) ?? { id: '', name: '', json: '' };
        if (call.id) {
          found.id = call.id;
        }
        if (call.function?.name) {
          found.name += call.function.name;
        }
        if (call.function?.arguments) {
          found.json += call.function.arguments;
        }
        this.calls.set(at, found);
      }
    }
    this.text += added;
    return added;
  }

  /* one event of an answer OpenAI's Responses API streams: the items of its output as they come and are done, the
     arguments of a call as they come, and why it ended */
  private responseEvent(event: unknown): void {
    const kept = event as {
      type?: string;
      output_index?: number;
      item?: Record<string, unknown>;
      delta?: unknown;
      response?: unknown;
    };
    const at = kept.output_index ?? 0;
    if ((kept.type === 'response.output_item.added' || kept.type === 'response.output_item.done') && kept.item) {
      this.item(at, kept.item);
    }
    if (kept.type === 'response.function_call_arguments.delta' && typeof kept.delta === 'string') {
      const call = this.calls.get(at) ?? { id: '', name: '', json: '' };
      call.json += kept.delta;
      this.calls.set(at, call);
    }
    if (kept.type === 'response.completed' || kept.type === 'response.incomplete') {
      this.response(kept.response);
    }
  }

  /* one item of what the Responses API answered: a call is kept with its arguments, whole where they are */
  private item(at: number, item: Record<string, unknown>): void {
    this.items.set(at, item);
    if (item.type !== 'function_call') {
      return;
    }
    const call = this.calls.get(at) ?? { id: '', name: '', json: '' };
    if (typeof item.call_id === 'string') {
      call.id = item.call_id;
    }
    if (typeof item.name === 'string') {
      call.name = item.name;
    }
    if (typeof item.arguments === 'string' && item.arguments) {
      call.json = item.arguments;
    }
    this.calls.set(at, call);
  }

  /* the response of the Responses API as it ended: why, and the items of its output where none came before */
  private response(response: unknown): void {
    const kept = response as {
      status?: string;
      incomplete_details?: { reason?: string } | null;
      output?: Array<Record<string, unknown>>;
    } | null;
    if (!kept) {
      return;
    }
    this.stopped = kept.incomplete_details?.reason ?? kept.status ?? this.stopped;
    if (!this.items.size) {
      (kept.output ?? []).forEach((item, at) => {
        this.item(at, item);
      });
    }
  }

  /* what the Responses API answered, item by item in their order, as the next request takes them back: the reasoning
     as it came, a message in its words, and the calls that are answered */
  private responseItems(calls: readonly ModelCall[]): unknown[] {
    const given = new Map(calls.map(call => [call.id, call.args]));
    const sent = new Set<string>();
    const back = [...this.items.entries()]
      .sort(([a], [b]) => a - b)
      .flatMap(([, item]): unknown[] => {
        if (item.type === 'reasoning') {
          return [item];
        }
        if (item.type === 'message') {
          const text = textOf('responses', { output: [item] });
          return text ? [{ role: 'assistant', content: text }] : [];
        }
        const id = String(item.call_id ?? '');
        if (item.type !== 'function_call' || !given.has(id)) {
          return [];
        }
        sent.add(id);
        return [{ type: 'function_call', call_id: id, name: item.name, arguments: JSON.stringify(given.get(id)) }];
      });
    /* a call that came in no item that was kept still goes back before what it answered */
    for (const call of calls) {
      if (!sent.has(call.id)) {
        back.push({ type: 'function_call', call_id: call.id, name: call.name, arguments: JSON.stringify(call.args) });
      }
    }
    return back;
  }

  /* an answer that came whole */
  whole(answered: unknown): void {
    this.text = textOf(this.api, answered);
    if (this.api === 'responses') {
      this.response(answered);
      return;
    }
    const kept = answered as {
      stop_reason?: string | null;
      container?: { id?: string } | null;
      content?: Array<{
        type?: string;
        id?: string;
        name?: string;
        input?: unknown;
        text?: string;
        thinking?: string;
        signature?: string;
        data?: string;
        citations?: unknown[];
      }>;
      choices?: Array<{
        finish_reason?: string | null;
        message?: { tool_calls?: Array<{ id?: string; function?: { name?: string; arguments?: string } }> };
      }>;
      candidates?: Array<{ finishReason?: string; content?: { parts?: unknown[] } }>;
    };
    if (this.api === 'anthropic') {
      this.stopped = kept.stop_reason ?? '';
      this.container = kept.container?.id ?? '';
      (kept.content ?? []).forEach((part, at) => {
        for (const citation of part.citations ?? []) {
          this.cite(citation);
        }
        this.blocks.set(
          at,
          isServerBlock(part.type ?? '')
            ? blockOf(present(part.type, 'part.type'), { raw: { ...(part as Record<string, unknown>) } })
            : blockOf(part.type ?? 'text', {
                id: part.id ?? (part.type === 'tool_use' ? `call${at}` : ''),
                name: part.name ?? '',
                json: part.type === 'tool_use' ? JSON.stringify(part.input ?? {}) : '',
                text: part.thinking ?? part.text ?? '',
                signature: part.signature ?? '',
                data: part.data ?? '',
              }),
        );
      });
    } else if (this.api === 'gemini') {
      this.parts.push(...(kept.candidates?.[0]?.content?.parts ?? []));
      this.stopped = kept.candidates?.[0]?.finishReason ?? '';
    } else {
      this.stopped = kept.choices?.[0]?.finish_reason ?? '';
      (kept.choices?.[0]?.message?.tool_calls ?? []).forEach((call, at) =>
        this.calls.set(at, {
          id: call.id ?? `call${at}`,
          name: call.function?.name ?? '',
          json: call.function?.arguments ?? '',
        }),
      );
    }
  }

  /* a page a part of the answer cites, where it names one */
  private cite(citation: unknown): void {
    const kept = citation as { url?: unknown; title?: unknown } | null | undefined;
    /* only a web page's address is listed: nothing else becomes a link */
    if (!kept || typeof kept.url !== 'string' || !/^https?:\/\//i.test(kept.url) || this.sources.has(kept.url)) {
      return;
    }
    this.sources.set(kept.url, { url: kept.url, title: typeof kept.title === 'string' ? kept.title : '' });
  }

  /* whether Anthropic paused the answer, while its server tools were at work: it goes on where it is asked again with
     what it said so far, unchanged */
  get paused(): boolean {
    return this.api === 'anthropic' && this.stopped === 'pause_turn';
  }
  /* what it said so far, as the request that lets it go on takes it */
  resumed(): unknown[] {
    const content = this.content([]);
    return content.length ? [{ role: 'assistant', content }] : [];
  }

  /* what Anthropic's server tools did in this answer, in words for its steps: what was searched, read and run, and
     what failed */
  serverSteps(): string[] {
    const steps: string[] = [];
    const names = new Map<string, string>();
    for (const [, one] of [...this.blocks.entries()].sort(([a], [b]) => a - b)) {
      const raw = one.raw;
      if (!raw) {
        continue;
      }
      if (one.type === SERVER_CALL) {
        const name = String(raw.name ?? '');
        names.set(String(raw.id ?? ''), name);
        const input = serverInput(one);
        if (name === 'web_search') {
          steps.push(`Searched the web for “${cut(String(input.query ?? ''), 120)}”`);
        } else if (name === 'web_fetch') {
          steps.push(`Read ${cut(String(input.url ?? ''), 120)}`);
        } else if (name.startsWith('tool_search')) {
          steps.push(`Looked for functions: “${cut(String(input.query ?? input.pattern ?? ''), 120)}”`);
        } else {
          steps.push('Ran code in Anthropic’s sandbox');
        }
        continue;
      }
      /* a server tool that failed answers with an error in place of what it found */
      const content = raw.content as { error_code?: unknown; type?: unknown } | unknown[] | undefined;
      const code =
        content && !Array.isArray(content) && typeof content.error_code === 'string' ? content.error_code : '';
      if (code) {
        const name = names.get(String(raw.tool_use_id ?? '')) ?? one.type.replace(/_tool_result$/, '');
        steps.push(`${name.replace(/_/g, ' ')} failed: ${code.replace(/_/g, ' ')}`);
      }
    }
    return steps;
  }

  /* the addresses Anthropic's web fetch read in this answer, in the order they were asked for: those it failed to
     read are left out, as nothing was downloaded */
  fetched(): string[] {
    const asked = new Map<string, string>();
    const failed = new Set<string>();
    for (const [, one] of [...this.blocks.entries()].sort(([a], [b]) => a - b)) {
      const raw = one.raw;
      if (!raw) {
        continue;
      }
      if (one.type === SERVER_CALL) {
        if (raw.name === 'web_fetch') {
          asked.set(String(raw.id ?? ''), String(serverInput(one).url ?? ''));
        }
        continue;
      }
      const content = raw.content as { error_code?: unknown } | unknown[] | undefined;
      if (content && !Array.isArray(content) && typeof content.error_code === 'string') {
        failed.add(String(raw.tool_use_id ?? ''));
      }
    }
    return [...asked.entries()].filter(([id, url]) => url && !failed.has(id)).map(([, url]) => url);
  }

  /* the functions it called */
  called(): ModelCall[] {
    const calls: ModelCall[] =
      this.api === 'anthropic'
        ? [...this.blocks.entries()]
            .sort(([a], [b]) => a - b)
            .filter(([, one]) => one.type === 'tool_use')
            .map(([, one]) => called(one.id, one.name, argsOf(one.json)))
        : this.api === 'gemini'
          ? this.parts.flatMap((part, at) => {
              const call = (part as { functionCall?: { id?: string; name?: string; args?: Record<string, unknown> } })
                .functionCall;
              return call ? [called(call.id ?? `call${at}`, call.name ?? '', call.args ?? {})] : [];
            })
          : [...this.calls.values()].map((one, at) => called(one.id || `call${at}`, one.name, argsOf(one.json)));
    /* an answer cut off at the length allowed ends in the middle of its last call, whatever its JSON reads as */
    if (this.cut && calls.length) {
      calls[calls.length - 1] = { ...present(calls[calls.length - 1], 'calls[calls.length - 1]'), broken: true };
    }
    return calls;
  }

  /* what Claude answered, its parts in the order they came, as the next request takes them back */
  private content(calls: readonly ModelCall[]): unknown[] {
    const given = new Map(calls.map(call => [call.id, call.args]));
    return [...this.blocks.entries()]
      .sort(([a], [b]) => a - b)
      .map(([, one]) => one)
      .flatMap((one): unknown[] => {
        if (one.type === 'thinking') {
          return [{ type: 'thinking', thinking: one.text, signature: one.signature }];
        }
        if (one.type === 'redacted_thinking') {
          return [{ type: 'redacted_thinking', data: one.data }];
        }
        if (one.type === 'tool_use') {
          return given.has(one.id) ? [{ type: 'tool_use', id: one.id, name: one.name, input: given.get(one.id) }] : [];
        }
        if (one.type === 'text') {
          return one.text ? [{ type: 'text', text: one.text }] : [];
        }
        /* a call of a server tool goes back with what it was given, whole; what it answered as it came */
        if (one.type === SERVER_CALL && one.raw) {
          return [{ ...one.raw, input: serverInput(one) }];
        }
        if (one.raw) {
          return [one.raw];
        }
        return [];
      });
  }

  /* what it said, where it called no function, and a word to it to go on: it stopped without a word, or was cut off */
  nudged(nudge: string): unknown[] {
    if (this.api === 'anthropic') {
      const content = this.content([]);
      return [
        ...(content.length ? [{ role: 'assistant', content }] : []),
        { role: 'user', content: [{ type: 'text', text: nudge }] },
      ];
    }
    if (this.api === 'gemini') {
      return [
        ...(this.parts.length ? [{ role: 'model', parts: this.parts }] : []),
        { role: 'user', parts: [{ text: nudge }] },
      ];
    }
    if (this.api === 'responses') {
      return [...this.responseItems([]), { role: 'user', content: nudge }];
    }
    return [...(this.text ? [{ role: 'assistant', content: this.text }] : []), { role: 'user', content: nudge }];
  }

  /* what it said and what the functions answered, as the next request takes them back */
  exchanged(calls: readonly ModelCall[], answers: readonly AgentToolAnswer[]): unknown[] {
    if (this.api === 'anthropic') {
      return [
        { role: 'assistant', content: this.content(calls) },
        {
          role: 'user',
          content: calls.map((call, at) => ({
            type: 'tool_result',
            tool_use_id: call.id,
            content: anthropicContent(answers[at]),
            ...(answers[at].failed ? { is_error: true } : {}),
          })),
        },
      ];
    }
    if (this.api === 'gemini') {
      return [
        { role: 'model', parts: this.parts },
        {
          role: 'user',
          parts: calls.map((call, at) => ({
            functionResponse: {
              name: call.name,
              ...(call.id.startsWith('call') ? {} : { id: call.id }),
              response: answers[at].failed ? { error: answers[at].said } : { result: answers[at].said },
              ...geminiParts(answers[at].file),
            },
          })),
        },
      ];
    }
    if (this.api === 'responses') {
      return [
        ...this.responseItems(calls),
        ...calls.map((call, at) => ({
          type: 'function_call_output',
          call_id: call.id,
          output: responsesOutput(answers[at]),
        })),
      ];
    }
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

/* An answer with a file it shows, as each API takes one in what a function answered: a document in the tool's result of
   Anthropic's, a file among the output of OpenAI's Responses API, and a part of the function's response of Gemini's. */
const anthropicContent = ({ said, file }: AgentToolAnswer): unknown =>
  file
    ? [
        { type: 'text', text: said },
        {
          type: 'document',
          source: { type: 'base64', media_type: file.mediaType, data: base64Of(file.bytes) },
          title: file.name,
        },
      ]
    : said;
const responsesOutput = ({ said, file }: AgentToolAnswer): unknown =>
  file
    ? [
        { type: 'input_text', text: said },
        {
          type: 'input_file',
          filename: file.name,
          file_data: `data:${file.mediaType};base64,${base64Of(file.bytes)}`,
        },
      ]
    : said;
const geminiParts = (file: AgentToolAnswer['file']): { parts?: unknown[] } =>
  file
    ? { parts: [{ inlineData: { mimeType: file.mediaType, data: base64Of(file.bytes), displayName: file.name } }] }
    : {};

/* the most bytes of files one answer of a model is sent, all its requests holding them: Anthropic's takes 32 MB, which
   they are a third larger in as text */
const MOST_SHOWN = 20 * 1024 * 1024;
/* whether the API and the model take a file in what a function answered: Gemini's do from the third generation on, and the
   chat completions other servers copy take words alone */
const takesFiles = (api: Dialect, model: string): boolean =>
  api === 'anthropic' || api === 'responses' || (api === 'gemini' && Number(/gemini-(\d+)/.exec(model)?.[1] ?? 0) >= 3);
/* an answer as the model can be sent it: with its file, or with words that say why not */
function sendable(answer: AgentToolAnswer, api: Dialect, model: string, shown: number): AgentToolAnswer {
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

const called = (id: string, name: string, args: Record<string, unknown> | undefined): ModelCall =>
  args ? { id, name, args } : { id, name, args: {}, broken: true };

/* what a call that came broken is answered */
const BROKEN =
  'This call was not run: it came cut off, before its arguments were whole (the answer reached the length it may have). Make it again, and make fewer calls in one answer.';
/* what a model is told that stopped without a word, or was cut off, where it called no function */
const SILENT =
  'You stopped without saying anything and without calling a function. Go on: do what was asked, with the functions where it changes a document, then say in words what you did, or why you cannot.';
const CUT_OFF =
  'Your answer was cut off: it reached the length it may have. Go on from where it stopped, in shorter steps.';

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
  container: string,
  /* whether OpenAI's Responses API is still asked for the model's reasoning: a model that refuses it is asked again
     without, and so for the rest of the answer */
  asks: { reasoning: boolean; stop?: AbortSignal },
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
      response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: quiet.signal });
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

/* words said after words said before, a paragraph apart */
const after = (before: string, text: string): string => (before && text ? `${before}\n\n${text}` : before || text);

/** Asks a model, with the conversation as it is with the question in it, and gives its answer. Where the server
    streams it, what it said so far is told to partial as it comes. Where functions are offered, each one the model
    calls is run, and the model is asked again with what it answered, until it answers in words alone. */
export async function askModel(
  settings: ModelSettings,
  system: string,
  conversation: Conversation,
  partial: (text: string, steps: readonly string[]) => void = () => {
    /* nothing to do */
  },
  timeoutMs = MODEL_MS,
  tools?: ModelTools,
  /* aborted where the person stopped the answer */
  stop?: AbortSignal,
): Promise<Answer> {
  /* the conversation as it was when the question was asked, sent alike in every request of this answer: the answer
     grows in the conversation itself while it comes (conversations.ts tells partial so), and a request that sent it
     along would hold the model's own words twice and change what came before the thinking Claude gives back, which
     its API then refuses as "bound to a different conversation" */
  const asked: Conversation = { ...conversation, messages: [...conversation.messages] };
  const steps = [`Asked ${settings.model} through ${API_NAMES[settings.api]}`];
  const itemIds = new Set<string>();
  const exchanged: unknown[] = [];
  let words = '';
  let nudges = 0;
  /* the sandbox Anthropic's server tools ran code in, which the next request of this answer goes on in, and the pages
     the answer cites */
  let container = '';
  const asks = { reasoning: true, stop };
  const sources = new Map<string, Source>();
  const cited = (text: string): string => withSources(text, [...sources.values()]);
  /* where the check of a download is offered (downloads.ts), what web fetch read and what was checked; a model that
     stops with a download unchecked is told to check it, once */
  const checks = !!tools?.tools.some(one => one.name === DOWNLOAD_CHECK);
  const fetched: string[] = [];
  const checked: string[] = [];
  let reminded = false;
  /* the bytes of the files the model was shown, which each of its requests holds again */
  let shown = 0;
  for (let round = 1; ; round++) {
    /* the person stopped the answer: no more requests, and what was said so far is what it said */
    if (stop?.aborted) {
      return { text: cited(words), itemIds: [...itemIds], steps };
    }
    const answered = await askOnce(
      settings,
      system,
      asked,
      tools?.tools ?? [],
      exchanged,
      text => {
        partial(after(words, text), steps);
      },
      timeoutMs,
      container,
      asks,
    );
    if ('failed' in answered) {
      const so = after(words, answered.text.trim());
      return { text: cited(so ? `${so}\n\n(${answered.failed})` : answered.failed), itemIds: [...itemIds], steps };
    }
    const { gathered } = answered;
    words = after(words, gathered.text.trim());
    container = gathered.container || container;
    for (const [url, source] of gathered.sources) {
      if (!sources.has(url)) {
        sources.set(url, source);
      }
    }
    fetched.push(...gathered.fetched());
    const searched = gathered.serverSteps();
    if (searched.length) {
      steps.push(...searched);
      partial(words, steps);
    }
    /* an answer Anthropic paused while its server tools were at work goes on where it is asked again with what it said
       so far, and no word more */
    if (gathered.paused) {
      if (round > MOST_ROUNDS) {
        words = after(words, `(Stopped: ${settings.model} paused ${MOST_ROUNDS} times in one answer.)`);
        break;
      }
      exchanged.push(...gathered.resumed());
      continue;
    }
    const calls = tools ? gathered.called() : [];
    if (!calls.length) {
      /* a model that stopped without a word, or was cut off before it was done, is asked to go on, a few times */
      const silent = !gathered.text.trim() && !!tools;
      if (tools && (silent || gathered.cut) && nudges < MOST_NUDGES && round <= MOST_ROUNDS) {
        nudges++;
        steps.push(
          gathered.cut
            ? `${settings.model} was cut off, and asked to go on`
            : `${settings.model} stopped without a word, and was asked to go on`,
        );
        partial(words, steps);
        exchanged.push(...gathered.nudged(gathered.cut ? CUT_OFF : SILENT));
        continue;
      }
      const unchecked = checks ? uncheckedOf(fetched, checked) : [];
      if (unchecked.length && !reminded && round <= MOST_ROUNDS) {
        reminded = true;
        steps.push(`${settings.model} read ${unchecked.length} download(s) without checking them, and was told to`);
        partial(words, steps);
        exchanged.push(...gathered.nudged(uncheckedSaid(unchecked)));
        continue;
      }
      break;
    }
    if (round > MOST_ROUNDS) {
      words = after(words, `(Stopped: ${settings.model} called functions ${MOST_ROUNDS} times in one answer.)`);
      break;
    }
    const answers: AgentToolAnswer[] = [];
    const api = dialectOf(settings);
    for (const call of calls) {
      const answer: AgentToolAnswer = call.broken
        ? { said: BROKEN, failed: true }
        : sendable(await present(tools, 'tools').run(call.name, call.args), api, settings.model, shown);
      shown += answer.file?.bytes.length ?? 0;
      answers.push(answer);
      if (call.name === DOWNLOAD_CHECK && !answer.failed) {
        checked.push(...downloadsOf(call.args));
      }
      for (const id of answer.changed ?? []) {
        itemIds.add(id);
      }
      steps.push(
        answer.failed ? `${call.name} was refused: ${cut(answer.said, 120)}` : (answer.step ?? `Called ${call.name}`),
      );
      partial(words, steps);
    }
    exchanged.push(...gathered.exchanged(calls, answers));
  }
  const unchecked = checks ? uncheckedOf(fetched, checked) : [];
  if (unchecked.length) {
    logUnchecked(unchecked);
    steps.push(`Not checked: ${unchecked.map(url => cut(url, 120)).join(', ')}`);
  }
  return { text: cited(words || `${settings.model} answered without words.`), itemIds: [...itemIds], steps };
}

/* an answer with the pages it cites listed after it, each a link, where it cites any */
const withSources = (text: string, sources: readonly Source[]): string =>
  sources.length
    ? `${text}\n\n**Sources**\n\n${sources.map(one => `- [${markdownLabel(one.title || one.url)}](${markdownUrl(one.url)})`).join('\n')}`
    : text;
/* a label and an address as a link of Markdown takes them: the brackets of a label and the parentheses and spaces of
   an address escaped, so a page's title cannot end the link */
const markdownLabel = (text: string): string =>
  text
    .replace(/[\\[\]]/g, '\\$&')
    .replace(/\s+/g, ' ')
    .trim();
const markdownUrl = (url: string): string =>
  url.replace(/[()\s]/g, char => (char === '(' ? '%28' : char === ')' ? '%29' : '%20'));

const cut = (text: string, most: number): string => (text.length > most ? text.slice(0, most) + '…' : text);

/* a time in whole seconds, in words */
const secondsOf = (ms: number): string => {
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  return `${seconds} second${seconds === 1 ? '' : 's'}`;
};
