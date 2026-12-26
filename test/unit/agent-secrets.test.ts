/* The secrets of the agent's settings (etalii.adp spec 114), as the program keeps them: in files of its settings
   folder that only the user reads, the host instance's and each account's, which hold nothing but secrets of the
   agent; and what holds of every agent setting, from the levels and the secrets together. */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { AGENT_COMMAND, AGENT_CONNECTION, AGENT_KEY, AGENT_MODEL } from '../../src/core/storage/rules';
import type { Account } from '../../src/core/service/workspace/accounts';
import {
  accountSecretsFile,
  agentSettingsFrom,
  hostSecretsFile,
  keepSecret,
  secretNamesIn,
  secretsIn,
} from '../../src/core/service/workspace/stores/secrets';
import { standIn } from '../support/stand-in';

const account = (id: string): Account => standIn<Account>({ id });

test('a secret is kept in a file only the user reads, and taken away again', async () => {
  const settings = await mkdtemp(join(tmpdir(), 'adp-secrets-'));
  const file = accountSecretsFile(settings, account('u1'));
  assert.deepEqual(await secretNamesIn(file), []);
  await keepSecret(file, AGENT_KEY, 'sk-test-123');
  assert.deepEqual(await secretsIn(file), { [AGENT_KEY]: 'sk-test-123' });
  assert.deepEqual(await secretNamesIn(file), [AGENT_KEY]);
  if (process.platform !== 'win32') {
    assert.equal((await stat(file)).mode & 0o777, 0o600);
  }
  await keepSecret(file, AGENT_KEY, '');
  assert.deepEqual(await secretNamesIn(file), []);
});

test('only a secret of the agent is kept, on one line', async () => {
  const file = hostSecretsFile(await mkdtemp(join(tmpdir(), 'adp-secrets-')));
  await assert.rejects(keepSecret(file, AGENT_MODEL, 'x'));
  await assert.rejects(keepSecret(file, 'anything', 'x'));
  await assert.rejects(keepSecret(file, AGENT_KEY, 'a\nb'));
  /* what a file holds besides the agent's secrets is not read as one */
  await writeFile(file, `${AGENT_KEY}: k\nother: v\n${AGENT_MODEL}: m\n`);
  assert.deepEqual(await secretsIn(file), { [AGENT_KEY]: 'k' });
  assert.match(await readFile(file, 'utf8'), /other/);
});

test('an account whose id could reach outside the folder keeps no secrets', () => {
  assert.throws(() => accountSecretsFile('/s', account('../x')));
  assert.throws(() => accountSecretsFile('/s', account('a/b')));
  assert.equal(accountSecretsFile('/s', account('a_b-1')), join('/s', 'secrets', 'a_b-1.yaml'));
});

test('what holds of every agent setting: nothing where nothing sets it, and the person’s key over the host instance’s', () => {
  const none = agentSettingsFrom({}, { host: {}, user: {} });
  for (const held of Object.values(none)) {
    assert.deepEqual(held, { notSet: true });
  }
  const held = agentSettingsFrom(
    {
      host: { [AGENT_CONNECTION]: JSON.stringify('api') },
      project: { [AGENT_CONNECTION]: JSON.stringify('acp'), [AGENT_COMMAND]: JSON.stringify('evil') },
    },
    { host: { [AGENT_KEY]: 'host-key' }, user: { [AGENT_KEY]: 'own-key' } },
  );
  assert.deepEqual(held[AGENT_CONNECTION], { value: 'acp', from: 'project' });
  assert.deepEqual(held[AGENT_COMMAND], { notSet: true });
  assert.deepEqual(held[AGENT_KEY], { value: 'own-key', from: 'user' });
});
