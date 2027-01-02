/* The questions a new conversation offers to start with, as the example agent answers them from what the documents of
   the project share and hold (src/core/service/workspace/example/understanding.ts). */
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import type { Item, ProjectStorage } from '../../../../../core/storage';
import { exampleServer, named, opened } from '../../../../../../test/support/for-tools';
import { leading, nth } from '../../../../../core/platform/present';
import { STARTERS } from '../client/starters';

/* what the agent answered in a conversation, once it has: a busy computer may take up to ten seconds */
async function answered(project: ProjectStorage, id: string): Promise<{ text: string; items: readonly Item[] }> {
  for (const until = Date.now() + 10_000; Date.now() < until;) {
    const messages = project.agent.messages(id);
    if (messages && messages.length > 1) {
      return nth(messages, 1);
    }
    await wait(5);
  }
  throw new Error('The answer did not arrive.');
}

test('the questions a new conversation offers are answered from what the documents share and hold', async () => {
  const server = await exampleServer('examples', { answerMs: 0 });
  after(() => server.close());
  const { storage } = await server.storage();
  const project = await opened(storage, storage.projects.lastOpenedId);
  const ask = async (text: string, about?: Item): Promise<{ text: string; items: readonly Item[] }> =>
    answered(project, await project.agent.ask(text, '', about));
  const [overview, connect, unknown, affect, diagram] = leading(STARTERS, 5);
  const outages = named(project, 'Data quality dynamics');
  assert.match((await ask(overview)).text, / holds 552 items under Ingestion, /);
  assert.match((await ask(overview, outages)).text, / holds 552 items under Ingestion, /);
  const connected = await ask(connect);
  assert.match(connected.text, /items are shared by more than one document of .*\n- .+: .+, .+ and .+\n/);
  assert.ok(connected.items.length > 2);
  assert.match((await ask(unknown)).text, /\n- .+\? \(.+\)\n/);
  assert.match((await ask(affect)).text, /^Select an item in the Explorer/);
  const affected = await ask(affect, outages);
  assert.match(affected.text, /^A change to Data quality dynamics can reach .*:\n(- .+\n)*- Data quality policy: /);
  assert.ok(affected.items.includes(named(project, 'Data quality policy')));
  assert.match((await ask(diagram, outages)).text, /of Data quality dynamics:\n- Mind map: /);
});
