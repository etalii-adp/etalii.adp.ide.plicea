/* The code a tool starts with that is applied to nothing: a library other tools take code of, with a function of the
   agent that needs no document. */
import type { Texts } from '../work';

const PUBLIC = `/* What other tools take of @NAME@: they import this file alone, and name the tool among the tools they need. What only the
   pages can use goes in client/public.ts, and what only the service can use in service/public.ts. */
export { wordsIn } from @'./format/words';
`;

const MODEL = `/* An example of what a library works out: replace it by what @NAME@ is for. */

/** How many words a text has. */
export const wordsIn = (text: string): number => text.match(/\\S+/g)?.length ?? 0;
`;

const SERVICE = `/* What @NAME@ says of itself to the service (src/core/platform/service/statement.ts, ToolService): the functions of the agent
   that work on no document. */
import type { ToolService } from @'../../../../../core/platform/service/statement';
import type { ToolFunction } from @'../../../../../core/platform/service/functions';
import { wordsIn } from @'../format/words';

const functions: readonly ToolFunction[] = [
  {
    name: 'count_words',
    description: 'Counts the words of a text.',
    parameters: {
      type: 'object',
      properties: { text: { type: 'string', description: 'The text whose words are counted.' } },
      required: ['text'],
    },
    meta: { title: 'Count the words of a text', effect: { does: 'reads' }, examples: [{ text: 'one two three' }] },
    run: ({ text }) => Promise.resolve({ said: 'It has ' + wordsIn(String(text)) + ' words.' }),
  },
];
export const tool = { functions } satisfies ToolService;
`;

const TEST = `/* What @NAME@ offers other tools. */
import assert from @'node:assert/strict';
import { test } from @'node:test';
import { wordsIn } from @'../public';

test('the words of a text are counted', () => {
  assert.equal(wordsIn('one two  three'), 3);
  assert.equal(wordsIn(' '), 0);
});
`;

export const LIBRARY: Texts = {
  'public.ts': PUBLIC,
  'format/words.ts': MODEL,
  'service/service.ts': SERVICE,
  'tests/@TOOL@.test.ts': TEST,
};
