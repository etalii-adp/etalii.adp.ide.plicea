/* Server-sent events, as a Managed Agents session streams what happens in it (etalii.adp spec 119, research R2): the
   data of each event, one at a time, until the stream ends or is let go. */

import { ignored } from '../../../../../../core/log';

/** Reads the events of a stream's body and hands each one's data, parsed as JSON, to `told`. */
export async function readEvents(body: ReadableStream<Uint8Array>, told: (data: unknown) => void): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let held = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    held += decoder.decode(value, { stream: true });
    held = eventsIn(held, told);
  }
}

/** Hands the data of every whole event in a text to `told`, and answers what is left of an event not yet whole. */
export function eventsIn(text: string, told: (data: unknown) => void): string {
  const events = text.replace(/\r\n/g, '\n').split('\n\n');
  const rest = events.pop() ?? '';
  for (const event of events) {
    const data = event
      .split('\n')
      .filter(line => line.startsWith('data:'))
      .map(line => line.slice(5).replace(/^ /, ''))
      .join('\n');
    if (!data) {
      continue;
    }
    try {
      told(JSON.parse(data) as unknown);
    } catch (error) {
      /* an event that is no JSON, as a heartbeat, tells nothing */ ignored('ai-anthropic-project/sse')(error);
    }
  }
  return rest;
}
