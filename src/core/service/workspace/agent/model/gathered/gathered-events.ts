/* Gathers an answer of the model while its events come in. */
import { type Block, CUT, type ModelCall, type Source, blockOf, deltaOf, isServerBlock, textOf } from '../answers';
import type { Dialect } from '../../model';
import { present } from '../../../../../platform/present';
import { asText } from '../../../../../platform/texts/as-text';

/** Gathers an answer of the model while its events come in. */
export abstract class GatheredEvents {
  text = '';
  /* why the answer ended, in the API's words, where it says so */
  stopped = '';
  /* the sandbox Anthropic ran code in, where it did */
  container = '';
  /* the pages the answer cites, each once */
  readonly sources = new Map<string, Source>();
  protected readonly blocks = new Map<number, Block>();
  protected readonly calls = new Map<number, { id: string; name: string; json: string }>();
  protected readonly parts: unknown[] = [];
  /* what OpenAI's Responses API answered, item by item, at the place of each in its output */
  private readonly items = new Map<number, Record<string, unknown>>();
  protected readonly api: Dialect;
  constructor(api: Dialect) {
    this.api = api;
  }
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
  protected response(response: unknown): void {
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
  protected responseItems(calls: readonly ModelCall[]): unknown[] {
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
        const id = asText(item.call_id);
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
  /* a page a part of the answer cites, where it names one */
  protected cite(citation: unknown): void {
    const kept = citation as { url?: unknown; title?: unknown } | null | undefined;
    /* only a web page's address is listed: nothing else becomes a link */
    if (!kept || typeof kept.url !== 'string' || !/^https?:\/\//i.test(kept.url) || this.sources.has(kept.url)) {
      return;
    }
    this.sources.set(kept.url, { url: kept.url, title: typeof kept.title === 'string' ? kept.title : '' });
  }
}
