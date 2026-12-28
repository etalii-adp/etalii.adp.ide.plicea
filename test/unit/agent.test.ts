/* The example agent on the program's service (etalii.adp spec 109, T027, T036): the conversations that are over,
   asking, the answer that arrives later, and what a conversation is kept apart from. */
import { leading, nth, present } from '../../src/core/platform/present';
import { STARTERS } from '../../src/tools/ide/ide-agent/0.0.1/client/starters';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import type { Item, ProjectStorage, Storage } from '../../src/core/storage';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Storage as PageStorage } from '../../src/core/storage';
import { pageOf, workerOn } from './example-server';
import { exampleServer, named, opened, refused, wait } from './support';

type Server = Awaited<ReturnType<typeof exampleServer>>;
const servers: Server[] = [];
after(async () => {
  for (const server of servers) {
    await server.close();
  }
});
/* a service on the examples whose agent answers at once, unless a test wants to catch it at work */
async function served(answerMs = 0): Promise<Server> {
  const server = await exampleServer('examples', { answerMs });
  servers.push(server);
  return server;
}
/* a page on a service with its project open; changed counts what the agent store told */
async function page(
  server?: Server,
): Promise<{ storage: Storage; project: ProjectStorage; told: () => number; changed: () => number; server: Server }> {
  const on = server ?? (await served());
  const { storage, told } = await on.storage();
  let changed = 0;
  const project = await opened(storage, storage.projects.lastOpenedId);
  project.agent.onChange(() => {
    changed++;
  });
  return { storage, project, told, changed: () => changed, server: on };
}
/* long enough for an answer that was asked for to have arrived */
const later = (ms = 40): Promise<void> => wait(ms);
/* whether the check of the project's code that starts when it opens is over: the page is told of its result by itself */
function checksOver(project: ProjectStorage): boolean {
  const checks = [...project.solution.all()].flatMap(item => project.status.checked(item) ?? []);
  return checks.length > 0 && checks.every(check => check.state !== 'waiting' && check.state !== 'checking');
}
/* waits until a page has heard what git says of its project and what the check of its code found, and was told nothing
   more for a while: on a busy computer that takes longer than a fixed wait allows for */
async function quiet(project: ProjectStorage, told: () => number): Promise<void> {
  const by = Date.now() + 30_000;
  let last = told();
  let since = Date.now();
  while (Date.now() < by) {
    await wait(20);
    if (told() !== last || !project.git.commits.length || !project.git.refs.length || !checksOver(project)) {
      last = told();
      since = Date.now();
    } else if (Date.now() - since >= 300) {
      return;
    }
  }
  throw new Error('The page did not come to rest.');
}
/* what was said in a conversation, once it has arrived; with `answered`, once the agent has answered: an answer that
   reads git takes longer on a busy computer, so it may take up to ten seconds */
async function said(project: ProjectStorage, id: string, answered = 0) {
  for (const until = Date.now() + 10_000; Date.now() < until;) {
    const m = project.agent.messages(id);
    if (m && m.length >= answered) {
      return m;
    }
    await wait(5);
  }
  throw new Error('The conversation did not arrive.');
}

test('the conversations that are over are listed newest first, and what was said arrives when it is asked for', async () => {
  const { project, changed } = await page();
  const list = project.agent.conversations;
  assert.ok(list.length >= 5);
  assert.equal(nth(list, 0).day, 'Today');
  assert.ok(list.every(c => c.title && c.time && c.last && c.messages >= 2 && !c.answering));
  assert.equal(project.agent.messages(nth(list, 1).id), undefined, 'what was said is not read before it is asked for');
  const before = changed();
  const messages = await said(project, nth(list, 1).id);
  assert.ok(changed() > before, 'the part that shows it is told when it is there');
  assert.equal(messages.length, nth(list, 1).messages);
  assert.ok(nth(messages, 0).mine && !nth(messages, 1).mine);
  assert.ok(
    nth(messages, 1).steps.length > 0 &&
      nth(messages, 1).items.length > 0 &&
      nth(messages, 1).items.every(x => project.solution.has(x)),
  );
  assert.equal(project.agent.messages('no-such-conversation'), undefined);
});

test('a question starts a conversation, and the answer arrives later as a change the page as a whole is not told of', async () => {
  const server = await served(150);
  const { project, told } = await page(server);
  const other = await page(server);
  const count = project.agent.conversations.length;
  /* what the service tells of the project by itself once it is open, as what git says, has been told by now */
  await quiet(project, told);
  await quiet(other.project, other.told);
  const toldBefore = told() + other.told();
  const id = await project.agent.ask('  What is wrong in this project?  ');
  assert.equal(project.agent.conversations.length, count + 1);
  assert.equal(nth(project.agent.conversations, 0).id, id);
  assert.equal(nth(project.agent.conversations, 0).title, 'What is wrong in this project?');
  assert.ok(nth(project.agent.conversations, 0).answering);
  assert.deepEqual(
    (await said(project, id)).map(m => m.mine),
    [true],
  );
  assert.equal((await refused(project.agent.ask('And now?', id))).code, 'busy');
  const messages = await said(project, id, 2);
  const answer = nth(messages, 1);
  assert.equal(messages.length, 2);
  assert.ok(!nth(project.agent.conversations, 0).answering);
  assert.match(answer.text, /^Validation finds 2 errors, 3 warnings and 3 notes in /);
  assert.ok(answer.items.length > 0 && answer.steps.length === 2);
  /* another window of the same person has the conversation as well, and neither page was told to draw everything again */
  assert.equal(nth(other.project.agent.conversations, 0).id, id);
  assert.equal((await said(other.project, id, 2)).length, 2);
  assert.ok(other.changed() >= 2);
  assert.equal(told() + other.told(), toldBefore);
});

test('the agent answers from the project as it is', async () => {
  const { project } = await page();
  const ask = async (text: string, about?: Item, conversation = ''): Promise<string> => {
    const id = await project.agent.ask(text, conversation, about);
    return present((await said(project, id, 2)).at(-1), '(await said(project, id, 2)).at(-1)').text;
  };
  const pipeline = named(project, 'Meter readings to Bronze');
  const ingestion = named(project, 'Ingestion');
  assert.match(await ask('Any problems here?', ingestion), /^Validation finds 1 problem under Ingestion:/);
  /* what git itself says of the examples' repository */
  assert.match(
    await ask('What changed?'),
    /^6 items have changes that are not committed on develop, in 9 files: .* The branch is 3 commits behind origin\/develop/,
  );
  assert.match(
    await ask('Who changed what lately?'),
    /^The last 5 commits on develop:\n• Add dedupe step to the meter readings pipeline \(Sam Rivera, /,
  );
  assert.match(
    await ask('Where is the outage map?'),
    /^49 items have that in their names:\n• Outage map, web page in Pages\n• Live outage map, TypeScript component in Components\n/,
  );
  assert.match(await ask('Where is the zeppelin?'), /^Nothing in .+ has "zeppelin" in its name\.$/);
  assert.match(await ask('Can we release?'), /The run button starts Deploy to staging\./);
  assert.match(
    await ask('Add something', ingestion),
    /^Ingestion takes 4 kinds of item: Group, Data pipeline, Data source, Scribbles\./,
  );
  assert.match(
    await ask('Tell me about this', pipeline),
    /^Meter readings to Bronze is a data pipeline in .+ › Ingestion › Pipelines\. .*It has changes that are not committed\. Validation finds 1 problem on it/,
  );
  assert.match(await ask('Hello'), /holds 539 items under Ingestion, /);
  /* once the item with the error is gone, so is what the agent says of it */
  await project.solution.remove(pipeline);
  assert.match(await ask('Any problems here?', ingestion), /^Validation finds 1 error, 3 warnings and 3 notes in /);
  /* a follow-up is said in the same conversation */
  const id = await project.agent.ask('What changed?');
  await said(project, id, 2);
  assert.equal(await project.agent.ask('And who did it?', id), id);
  assert.deepEqual(
    (await said(project, id, 4)).map(m => m.mine),
    [true, false, true, false],
  );
  assert.equal(present(project.agent.conversation(id), 'project.agent.conversation(id)').messages, 4);
});

test('the questions a new conversation offers are answered from what the documents share and hold', async () => {
  const { project } = await page();
  const ask = async (text: string, about?: Item): Promise<{ text: string; items: readonly Item[] }> =>
    nth(await said(project, await project.agent.ask(text, '', about), 2), 1);
  const [overview, connect, unknown, affect, diagram] = leading(STARTERS, 5);
  const outages = named(project, 'Data quality dynamics');
  assert.match((await ask(overview)).text, / holds 539 items under Ingestion, /);
  assert.match((await ask(overview, outages)).text, / holds 539 items under Ingestion, /);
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

test('an empty question is refused', async () => {
  const { project } = await page();
  assert.equal((await refused(project.agent.ask('   '))).code, 'empty');
});

test('a conversation is renamed and deleted, and is told to the other window', async () => {
  const server = await served();
  const { project } = await page(server);
  const other = await page(server);
  const first = nth(project.agent.conversations, 0);
  const count = project.agent.conversations.length;
  await project.agent.rename(first.id, '  The pipeline and the model  ');
  assert.equal(
    present(project.agent.conversation(first.id), 'project.agent.conversation(first.id)').title,
    'The pipeline and the model',
  );
  await later();
  assert.equal(
    present(other.project.agent.conversation(first.id), 'what conversation answers').title,
    'The pipeline and the model',
  );
  assert.equal((await refused(project.agent.rename(first.id, ' '))).code, 'empty');
  await said(other.project, first.id);
  const done = await project.agent.remove(first.id);
  assert.match(done.message, /^Deleted the conversation "The pipeline and the model"$/);
  assert.equal(project.agent.conversations.length, count - 1);
  await later();
  assert.equal(other.project.agent.conversation(first.id), undefined);
  assert.equal(other.project.agent.messages(first.id), undefined);
  assert.equal((await refused(project.agent.ask('Still there?', first.id))).code, 'gone');
});

test('taking a change back leaves the conversations as they are', async () => {
  const { project } = await page();
  const item = named(project, 'Home');
  const count = project.agent.conversations.length;
  await project.solution.rename(item, 'Start');
  const id = await project.agent.ask('Tell me about this', '', item);
  await said(project, id, 2);
  await project.history.undo();
  assert.equal(item.name, 'Home');
  /* read again, so it is what the service holds and not what this page remembers */
  await project.agent.load();
  assert.equal(project.agent.conversations.length, count + 1);
  assert.match(nth(await said(project, id, 2), 1).text, /^Start is a web page/);
  await project.history.redo();
  await project.agent.load();
  assert.equal(project.agent.conversations.length, count + 1);
});

test('a question the agent was still answering when its part stopped is answered by the part that starts again', async () => {
  /* the part that stops: it would answer after a second and a half, after it is gone */
  const first = await served(1_500);
  const { project } = await page(first);
  const asked = Date.now();
  const id = await project.agent.ask('What is wrong in this project?');
  assert.ok(nth(project.agent.conversations, 0).answering);
  /* what it kept says the agent is answering; a page's storage that starts again reads that */
  const kept = join(first.folder, 'settings', 'data', 'agent');
  const until = Date.now() + 5_000;
  while (Date.now() < until && !(await keptFiles(kept)).some(text => text.includes('"answering":true'))) {
    await wait(10);
  }
  await first.shown.close();
  /* the part that stopped says nothing more: what it kept is as it was left once its answer would have come, so the
     answer below is the one of the part that starts again (on a busy computer its answer may have come before it
     stopped, and is then what it left, once it is written: that may still be on its way as the part stops) */
  if (Date.now() - asked >= 1_500) {
    await wait(1_000);
  }
  const left = await keptFiles(kept);
  await wait(Math.max(500, asked + 2_500 - Date.now()));
  assert.deepEqual(await keptFiles(kept), left, 'the part that stopped kept an answer after it stopped');
  const again = workerOn(first.folder, 'examples', { answerMs: 0 });
  const other = pageOf(again);
  try {
    const storage = new PageStorage(other.wire);
    await Promise.all([storage.catalogue.load(), storage.identity.load(), storage.projects.load()]);
    const reopened = await opened(storage, storage.projects.lastOpenedId);
    assert.equal(nth(reopened.agent.conversations, 0).id, id);
    const messages = await said(reopened, id, 2);
    assert.equal(messages.length, 2, 'the agent answered the question nobody was left to answer');
    assert.ok(!nth(reopened.agent.conversations, 0).answering);
  } finally {
    other.close();
    await again.close();
  }
});

/* what the agent kept of the conversations of every project in a data folder */
/* what the agent keeps in a folder, file by file: a file being written is first a .tmp beside it, renamed when it is
   whole, so that one is not what was kept, and may be gone by the time it would be read */
async function keptFiles(folder: string): Promise<string[]> {
  const names = (await readdir(folder).catch(() => [] as string[])).filter(name => !name.endsWith('.tmp'));
  return (await Promise.all(names.map(name => readFile(join(folder, name), 'utf8').catch(() => undefined)))).filter(
    (text): text is string => text !== undefined,
  );
}
