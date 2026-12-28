/* Option A (etalii.adp spec 115, T003): Plicea asks a model through its API, with the whole conversation, and gives
   what it answers. The four APIs of spec 114: Anthropic Messages, OpenAI, Google Gemini and OpenAI-compatible (Ollama,
   LM Studio, vLLM, ...). The address is the one that was set, and nothing else: no address is assumed (FR-008). The key
   goes only to that address, as the API takes it, and never into an answer: what a server says back is cut short and
   has the key taken out. The functions of Plicea (tools.ts) are offered where they are given: an experiment beyond
   FR-017. */
import { Author, type Conversation } from '../../../storage/gen/adp/storage/v1/agent_pb';
import type { AgentParameters } from '../../../platform/service/agent';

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
  'The functions of the tools other than the one of the document in focus are not shown to you until you look for them: search for them with tool_search_tool_bm25 by what you want to do and the kind of document, such as "add a node to a mind map", before you say you cannot do something. Where you know the tool, show_functions shows you all of its functions at once. A function that a guide or an answer names is there: when you were not shown it, call show_functions with the tool its name begins with.';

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
export const SAID = 300;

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

/* Anthropic keeps what comes before such a mark for a few minutes, and reads it again in the next request at a fraction
   of the time and the price: the functions with the system prompt, which every request of an answer sends alike, and
   what was called and answered so far, which each sends again with a little more */
const CACHED = { cache_control: { type: 'ephemeral' } } as const;
/* what was exchanged, with the last answer of a function marked so */
function cachedLast(exchanged: readonly unknown[]): readonly unknown[] {
  const last = exchanged.at(-1) as { role?: string; content?: unknown } | undefined;
  if (last?.role !== 'user' || !Array.isArray(last.content) || !last.content.length) {
    return exchanged;
  }
  const blocks = last.content as readonly object[];
  return [...exchanged.slice(0, -1), { ...last, content: [...blocks.slice(0, -1), { ...blocks.at(-1), ...CACHED }] }];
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
          system: [{ type: 'text', text: defer ? `${system}\n\n${DEFERRED_SAID}` : system, ...CACHED }],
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
          messages: [...turns.map(turn => ({ role: turn.role, content: turn.text })), ...cachedLast(exchanged)],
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

/** A function a model is offered: its name, what it does and what it takes. */
export interface ModelFunction {
  readonly name: string;
  readonly description: string;
  readonly parameters: AgentParameters;
  /* the name of the tool whose function it is, as its functions' names begin with it; none for Plicea's own */
  readonly family?: string;
  /* a function the model may be left to find with tool search, rather than be shown, where the request defers */
  readonly deferrable?: boolean;
}
