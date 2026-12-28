/* What a model answers, piece by piece, in the words of each of its interfaces. */
import { type Dialect, type ModelFunction, SAID } from '../model';
import { timingSafeEqual } from 'node:crypto';
import { present } from '../../../../platform/present';
import type { AgentToolAnswer } from '../tools';
import { base64Of } from '../../../../platform/texts/base64';
import { ignored } from '../../../../log';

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
export function said(text: string, key: string): string {
  let words = text;
  try {
    const kept = JSON.parse(text) as { error?: { message?: string } | string; message?: string };
    words = typeof kept.error === 'string' ? kept.error : (kept.error?.message ?? kept.message ?? text);
  } catch (error) {
    /* not JSON: the words as they are */ ignored('workspace/agent/answers')(error);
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
/* how many times a model may call functions in one answer before it is stopped: ample, as work such as writing a tool
   takes many small steps and the person can stop it at any time, so that it only ends one that never does. A model that
   makes the same calls and is answered the same that many times in a row is stopped long before */
export const MOST_ROUNDS = 250;
export const MOST_SAME = 10;
/* how many times a model that stopped without a word, or was cut off, is asked to go on */
export const MOST_NUDGES = 2;

/* the arguments of a call, from their JSON; none where they are no JSON object */
export const argsOf = (text: string): Record<string, unknown> | undefined => {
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
export const CUT: ReadonlySet<string> = new Set(['max_tokens', 'length', 'MAX_TOKENS', 'max_output_tokens']);

/* one part of what Claude answered, kept as it came, to be given back as it was: its thinking with it (the API asks
   that it be given back unchanged with the answers of the functions) */
export interface Block {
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
export const SERVER_CALL = 'server_tool_use';
const isServerResult = (type: string): boolean => type.endsWith('_tool_result') && type !== 'tool_result';
export const isServerBlock = (type: string): boolean => type === SERVER_CALL || isServerResult(type);
/* what a call of a server tool was given: streamed as JSON in parts, or whole where the answer came whole */
export const serverInput = (one: Block): Record<string, unknown> =>
  (one.json ? argsOf(one.json) : undefined) ??
  (typeof one.raw?.input === 'object' && one.raw.input !== null ? (one.raw.input as Record<string, unknown>) : {});
/** A page a model's answer cites, as a web search found it. */
export interface Source {
  readonly url: string;
  readonly title: string;
}
export const blockOf = (type: string, from: Partial<Block> = {}): Block => ({
  type,
  text: '',
  signature: '',
  data: '',
  id: '',
  name: '',
  json: '',
  ...from,
});

/* An answer with a file it shows, as each API takes one in what a function answered: a document in the tool's result of
   Anthropic's, a file among the output of OpenAI's Responses API, and a part of the function's response of Gemini's. */
export const anthropicContent = ({ said, file, shows }: AgentToolAnswer): unknown =>
  shows
    ? shows.map(name => ({ type: 'tool_reference', tool_name: name }))
    : file
      ? [
          { type: 'text', text: said },
          {
            type: 'document',
            source: { type: 'base64', media_type: file.mediaType, data: base64Of(file.bytes) },
            title: file.name,
          },
        ]
      : said;
export const responsesOutput = ({ said, file }: AgentToolAnswer): unknown =>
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
export const geminiParts = (file: AgentToolAnswer['file']): { parts?: unknown[] } =>
  file
    ? { parts: [{ inlineData: { mimeType: file.mediaType, data: base64Of(file.bytes), displayName: file.name } }] }
    : {};

export const called = (id: string, name: string, args: Record<string, unknown> | undefined): ModelCall =>
  args ? { id, name, args } : { id, name, args: {}, broken: true };

export const cut = (text: string, most: number): string => (text.length > most ? text.slice(0, most) + '…' : text);
