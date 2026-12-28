/* What the calls of a network client answered, in words, for the agent. */
import type { Answer, AnswerBrief, Body, Talk } from '../format/answer';
import { dumped, fromBase64, sizeSaid, timeSaid } from '../format/bytes';
import type { NetRequest } from '../document';

/* what was sent or received as text: bytes that are none as a dump of their start */
const textOf = (body: Body): string => body.text ?? dumped(fromBase64(body.base64 ?? '').subarray(0, 1024));

/* the most of what was received that the agent reads */
const MOST_SAID = 12_000;
/** An answer in words, for the agent. */
export function answerSaid(answer: Answer): string {
  if (answer.error !== undefined) {
    return `It was not answered: ${answer.error}`;
  }
  const size = answer.received.reduce((sum, body) => sum + body.size, 0);
  const lines = [
    `${answer.valid ? 'Valid' : 'Not valid'}. ${[answer.status, answer.reason].filter(Boolean).join(' ')} from ${answer.address} in ${timeSaid(answer.took.all)}, ${sizeSaid(size)}.`,
    ...answer.judged.map(
      one => `- ${one.ok ? 'holds' : 'does not hold'}: ${one.said}${one.found ? ` (it is ${one.found})` : ''}`,
    ),
    ...(answer.notes ?? []),
  ];
  const headers = [...(answer.headers ?? []), ...(answer.trailers ?? [])];
  if (headers.length) {
    lines.push('', 'Headers:', ...headers.map(([name, value]) => `${name}: ${value}`));
  }
  let left = MOST_SAID;
  answer.received.forEach((body, at) => {
    const text = textOf(body);
    lines.push('', answer.received.length > 1 ? `Message ${at + 1} (${sizeSaid(body.size)}):` : 'Received:');
    lines.push(
      text.slice(0, left) + (text.length > left ? `\n(${text.length - left} more characters are left out)` : ''),
    );
    left = Math.max(0, left - text.length);
  });
  return lines.join('\n');
}
/** How the last answers came out in words, with what each request is called. */
export const briefsSaid = (briefs: readonly AnswerBrief[], requests: readonly NetRequest[]): string =>
  briefs.length
    ? briefs
        .map(one => {
          const name = requests.find(each => each.id === one.request)?.name;
          const which = name === undefined ? one.request : `${name} (id ${one.request})`;
          const status = one.status ? `, ${one.status}` : '';
          return `- ${which}: ${one.valid ? 'valid' : 'not valid'}${status}${one.wrong.map(each => `\n  - ${each}`).join('')}`;
        })
        .join('\n')
    : 'No request was sent since Plicea started.';

const WAYS = { sent: 'sent', heard: 'received', note: 'note' } as const;
/** What was said over a connection from a line on in words, and where to read on from. */
export function talkSaid(talk: Talk, from: number): string {
  const state = talk.open ? 'The connection is open.' : 'The connection is closed.';
  const told: string[] = [];
  let left = MOST_SAID;
  for (const line of talk.lines) {
    const text = textOf(line.body);
    /* a line that is longer than all there is room for is cut, and never keeps those after it from being read */
    if (told.length && text.length > left) {
      break;
    }
    const over = text.length > left ? `\n(${text.length - left} more characters are left out)` : '';
    told.push(`[${from + told.length}] ${WAYS[line.way]} after ${timeSaid(line.at)}: ${text.slice(0, left)}${over}`);
    left = Math.max(0, left - text.length);
  }
  const next = from + told.length;
  const more = next < talk.count ? ` ${talk.count - next} more lines are there.` : '';
  return [state, ...(told.length ? told : ['Nothing new was said over it.']), `Read on from line ${next}.${more}`].join(
    '\n',
  );
}
