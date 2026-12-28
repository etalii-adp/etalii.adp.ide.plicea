/* Gathers the pieces of an answer into its text, its calls and its sources. */
import {
  type ModelCall,
  SERVER_CALL,
  anthropicContent,
  argsOf,
  blockOf,
  called,
  cut,
  geminiParts,
  isServerBlock,
  responsesOutput,
  serverInput,
  textOf,
} from './answers';
import { nth, present } from '../../../../platform/present';
import { asText } from '../../../../platform/texts/as-text';
import type { AgentToolAnswer } from '../tools';
import { GatheredEvents } from './gathered/gathered-events';

/* What one request to a model answers, gathered from its events or from its whole answer: its words, the functions
   it called, and what it said as the API takes it back in the next request. */
export class Gathered extends GatheredEvents {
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
        const name = asText(raw.name);
        names.set(asText(raw.id), name);
        const input = serverInput(one);
        if (name === 'web_search') {
          steps.push(`Searched the web for “${cut(asText(input.query), 120)}”`);
        } else if (name === 'web_fetch') {
          steps.push(`Read ${cut(asText(input.url), 120)}`);
        } else if (name.startsWith('tool_search')) {
          steps.push(`Looked for functions: “${cut(asText(input.query ?? input.pattern), 120)}”`);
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
        const name = names.get(asText(raw.tool_use_id)) ?? one.type.replace(/_tool_result$/, '');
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
          asked.set(asText(raw.id), asText(serverInput(one).url));
        }
        continue;
      }
      const content = raw.content as { error_code?: unknown } | unknown[] | undefined;
      if (content && !Array.isArray(content) && typeof content.error_code === 'string') {
        failed.add(asText(raw.tool_use_id));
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
            content: anthropicContent(nth(answers, at)),
            ...(nth(answers, at).failed ? { is_error: true } : {}),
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
              response: nth(answers, at).failed ? { error: nth(answers, at).said } : { result: nth(answers, at).said },
              ...geminiParts(nth(answers, at).file),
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
          output: responsesOutput(nth(answers, at)),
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
      ...calls.map((call, at) => ({ role: 'tool', tool_call_id: call.id, content: nth(answers, at).said })),
    ];
  }
}
