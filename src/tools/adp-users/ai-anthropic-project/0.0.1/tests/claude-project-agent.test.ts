/* What the agent does in the Claude project an item shows, beside reading what was kept: it reads the threads and a
   thread anew, sends a message into one, and tells the models and the plan usage. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolCallIo, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { calls } from '../service/calls/calls';
import { usageSaid } from '../service/calls/said';
import { FIXTURES, fixtureIo } from './fixture-io';
import { nth } from '../../../../../core/platform/present';

const SESSION = '11111111-aaaa-4bbb-8ccc-000000000001';

/* an item that shows a project of the fixtures, or none, and the commands that were run for it */
function shown(document: string) {
  const ran: string[][] = [];
  const io: ToolCallIo = {
    ...fixtureIo(),
    run: (command, args) => {
      ran.push([command, ...args]);
      return Promise.resolve({ code: 0, out: '{}', err: '' });
    },
  };
  const settings: Record<string, string> = { source: 'local', claudeFolder: `${FIXTURES}/claude` };
  const kept = new Map<string, string>();
  const host: ToolServiceHost = {
    item: 'item-1',
    project: 'p1',
    account: `account-${Math.random()}`,
    secret: () => Promise.resolve(undefined),
    setting: key => Promise.resolve(settings[key]),
    settingOf: () => Promise.resolve(undefined),
    kept: name => Promise.resolve(kept.get(name) ?? null),
    keep: (name, text) => {
      kept.set(name, text);
      return Promise.resolve();
    },
    forget: name => {
      kept.delete(name);
      return Promise.resolve();
    },
    push: () => undefined,
    offered: { ownComputer: true, online: false, processes: true, network: true },
    io: () => io,
    document: () => Promise.resolve(document),
  };
  const told = async (name: string, args: Record<string, unknown> = {}): Promise<string> => {
    const call = calls[name] as ToolCall<Record<string, unknown>>;
    return call.agent?.said(await call.run(args, host), args) ?? '';
  };
  return { ran, told };
}

test('the agent reads the threads and a thread of the project the item shows', async () => {
  const { told } = shown('project: -home-me-shop\n');
  assert.match(await told('threads'), new RegExp(`\\(id ${SESSION}, `));
  assert.match(await told('messages', { thread: SESSION }), /^User[^]*\n\nClaude/);
  assert.match(await told('models', { thread: SESSION }), /- Opus \(id opus\)/);
});
test('the agent sends a message into a thread, and one that starts with a dash is no option of the command', async () => {
  const { told, ran } = shown('project: -home-me-shop\n');
  assert.match(await told('send', { thread: SESSION, text: '--version' }), /was sent/);
  assert.equal(nth(ran, 0).at(-1), ' --version');
  assert.ok(nth(ran, 0).includes(SESSION));
});
test('an item that shows no project is said so', async () => {
  await assert.rejects(async () => shown('').told('threads'), /choose one first/);
});
test('the plan usage is said, and why it cannot be read', async () => {
  assert.match(await shown('').told('usage'), /no claude.ai sign-in token/);
  assert.equal(
    usageSaid({ fiveHour: { used: 0.42, resets: '2026-12-26T15:00:00Z' }, week: { used: 0.1 }, read: '' }),
    '- 5-hour limit: 42% used, starts again at 2026-12-26T15:00:00Z\n- Weekly limit: 10% used',
  );
});
