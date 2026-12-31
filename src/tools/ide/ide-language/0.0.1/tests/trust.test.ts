/* Trust (trust of a project, etalii.adp spec 126, FR-029, FR-030, FR-043, SC-008): a language whose service can run
   code of the project starts nothing until the person trusts the project; only a call a page of the person makes can
   answer, so the agent cannot; the answer is kept for that person in the program's data folder, by the folder of the
   project, and never in the project; and the trust can be taken back, which ends the program. */
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, before, test } from 'node:test';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { toolTrust, trustAnswered, trustKept } from '../../../../../core/service/workspace/trust';
import { stateSaid } from '../service/agent/functions';
import { languageCalls, languageDisposed, languageSessions, type LanguageSaid, type LanguageStateOf } from '../public';
import { heard, hostOf, saidOf, until } from './support';
import { leading } from '../../../../../core/platform/present';

let root = '';
let data = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-trust-project-'));
  data = await mkdtemp(join(tmpdir(), 'plicea-trust-data-'));
  await writeFile(join(root, 'a.tl'), 'def alpha\n');
});
after(async () => {
  await rm(root, { recursive: true, force: true });
  await rm(data, { recursive: true, force: true });
});
const used: LanguageSaid[] = [];
afterEach(async () => {
  for (const said of used.splice(0)) {
    languageDisposed(said);
  }
  await rm(join(data, 'trust'), { recursive: true, force: true });
});
const language = (name: string, runsCode: boolean): LanguageSaid => {
  const said = saidOf(name, [], runsCode ? { runsCode: true as const } : {});
  used.push(said);
  return said;
};
/* a host as a page of the person is handed one, and as the agent is: the same but for who may answer */
const hostAs = (account: string, byPerson: boolean, folder = root): ToolServiceHost => ({
  ...hostOf(folder, heard()),
  account,
  trust: toolTrust(data, account, folder, byPerson),
});
const call = <R>(said: LanguageSaid, name: string, args: Record<string, unknown>, host: ToolServiceHost): Promise<R> =>
  Promise.resolve((languageCalls(said)[name] as ToolCall<Record<string, unknown>, R>).run(args, host));
const stateOf = (said: LanguageSaid, host: ToolServiceHost): Promise<LanguageStateOf> => call(said, 'state', {}, host);
const pids = (name: string): number[] =>
  languageSessions()
    .filter(one => one.key.includes(`\n${name}\n`))
    .flatMap(one => (one.pid === undefined ? [] : [one.pid]));
const SHOWN = { file: 'a.tl', text: 'wrong\n', version: 1 };

test('a language that can run code of the project starts nothing until the person trusts the project', async () => {
  const said = language('Careful', true);
  const page = hostAs('ada', true);
  await call(said, 'opened', SHOWN, page);
  const waiting = await stateOf(said, page);
  assert.equal(waiting.state, 'untrusted');
  assert.equal(waiting.trust, 'unasked');
  assert.match(waiting.why ?? '', /can run code of this project, so it starts only once you trust the project\.$/);
  assert.deepEqual(pids('Careful'), [], 'no program was started');
  /* asked again, it still starts nothing */
  await call(said, 'typed', { ...SHOWN, version: 2 }, page);
  await call(said, 'describe', { file: 'a.tl', line: 1, column: 1 }, page);
  assert.deepEqual(pids('Careful'), []);

  /* the person trusts it: the file that waited is served */
  await call(said, 'trust', { trusted: true }, page);
  await until(() => pids('Careful').length === 1, 'its program to start');
  const running = await stateOf(said, page);
  assert.equal(running.state, 'running');
  assert.equal(running.trust, 'trusted');
});

test('a language that runs no code of the project asks for no trust', async () => {
  const said = language('Plain', false);
  const page = hostAs('ada', true);
  await call(said, 'opened', SHOWN, page);
  const state = await stateOf(said, page);
  assert.equal(state.state, 'running');
  assert.equal(state.trust, undefined);
});

test('the agent cannot trust a project: it has no function for it, and its calls cannot answer', async () => {
  const said = language('Guarded', true);
  const calls = languageCalls(said);
  assert.equal(calls.trust?.agent, undefined, 'trust is no function of the agent');
  const agent = hostAs('ada', false);
  await call(said, 'opened', SHOWN, agent);
  await assert.rejects(call(said, 'trust', { trusted: true }, agent), /Only the person/);
  assert.equal(await trustAnswered(data, 'ada', root), undefined, 'nothing was kept');
  const state = await stateOf(said, agent);
  assert.equal(state.state, 'untrusted');
  assert.deepEqual(pids('Guarded'), []);
  /* it is told in a sentence why the language does not answer */
  assert.match(stateSaid(state), /waits for the project to be trusted/);
  /* a host with no trust to ask, as one made by hand, is not trusted either */
  const bare = { ...hostOf(root, heard()), project: 'bare' };
  await call(said, 'opened', SHOWN, bare);
  assert.equal((await stateOf(said, bare)).state, 'untrusted');
});

test('the answer is kept for the person in the data folder, by the folder of the project, and not in the project', async () => {
  const said = language('Kept', true);
  const before = (await readdir(root)).sort();
  await call(said, 'trust', { trusted: true }, hostAs('ada', true));
  assert.deepEqual((await readdir(root)).sort(), before, 'nothing was written in the project');
  const kept = JSON.parse(await readFile(join(data, 'trust', 'ada.json'), 'utf8')) as Record<string, boolean>;
  assert.deepEqual(kept, { [root]: true });
  /* another person on the same computer was not asked, and another folder is another project */
  assert.equal(await trustAnswered(data, 'ada', root), true);
  assert.equal(await trustAnswered(data, 'grace', root), undefined);
  const copy = await mkdtemp(join(tmpdir(), 'plicea-trust-copy-'));
  try {
    assert.equal(await trustAnswered(data, 'ada', copy), undefined);
    const elsewhere = { ...hostAs('ada', true, copy), project: 'copy' };
    await call(said, 'opened', SHOWN, elsewhere);
    assert.equal((await stateOf(said, elsewhere)).state, 'untrusted');
  } finally {
    await rm(copy, { recursive: true, force: true });
  }
  /* a file that is no answers is read as none */
  await writeFile(join(data, 'trust', 'grace.json'), '[true]');
  assert.equal(await trustAnswered(data, 'grace', root), undefined);
});

test('Not Now is an answer too, and the trust can be given later and taken back, which ends the program', async () => {
  const said = language('Changed', true);
  const page = hostAs('ada', true);
  await call(said, 'opened', SHOWN, page);
  await call(said, 'trust', { trusted: false }, page);
  const refused = await stateOf(said, page);
  assert.equal(refused.state, 'untrusted');
  assert.equal(refused.trust, 'refused', 'the person is not asked again');
  assert.deepEqual(pids('Changed'), []);

  await call(said, 'trust', { trusted: true }, page);
  await until(() => pids('Changed').length === 1, 'its program to start');
  const [pid] = leading(pids('Changed'), 1);
  await call(said, 'trust', { trusted: false }, page);
  const back = await stateOf(said, page);
  assert.equal(back.state, 'untrusted');
  assert.deepEqual(pids('Changed'), []);
  await until(() => {
    try {
      process.kill(pid, 0);
      return false;
    } catch {
      return true;
    }
  }, 'its program to end');
});

test('two answers given at once are both kept, and an answer can be forgotten', async () => {
  await Promise.all([trustKept(data, 'ada', '/projects/one', true), trustKept(data, 'ada', '/projects/two', false)]);
  assert.equal(await trustAnswered(data, 'ada', '/projects/one'), true);
  assert.equal(await trustAnswered(data, 'ada', '/projects/two'), false);
  await trustKept(data, 'ada', '/projects/one', undefined);
  assert.equal(await trustAnswered(data, 'ada', '/projects/one'), undefined);
  assert.equal(await trustAnswered(data, 'ada', '/projects/two'), false);
});
