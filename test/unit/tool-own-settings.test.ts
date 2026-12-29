/* A tool's own settings that only a person or the host instance sets (etalii.adp spec 119, FR-010c,
   contracts/tool-calls.md): kept as toolOwn.<kind>.<key>, never at a project's or a workspace's level, so that a
   project's files cannot name a folder or a command of the computer that opens it; and what a tool's call is given of
   its settings for the person who asks. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { notSettableWhy, settableAt, toolOwnSettingOf } from '../../src/core/storage/rules';
import { toolSettingsFor } from '../../src/core/service/workspace/stores/layers/serve-layers';
import type { Workspace } from '../../src/core/service/workspace/stores/shared';
import type { Account } from '../../src/core/service/workspace/accounts';
import type { Opened } from '../../src/core/service/workspace/stores/opened';
import { standIn } from '../support/stand-in';

test('a setting a tool keeps for the person alone is set only by the person or the host instance', () => {
  const key = 'toolOwn.ai-anthropic-project.claudeCommand';
  assert.deepEqual(toolOwnSettingOf(key)?.levels, ['host', 'user']);
  assert.equal(settableAt(key, 'host'), true);
  assert.equal(settableAt(key, 'user'), true);
  assert.equal(settableAt(key, 'workspace'), false);
  assert.equal(settableAt(key, 'project'), false);
  assert.match(notSettableWhy(key, 'project'), /your own computer/);
  assert.equal(toolOwnSettingOf('toolOwn.ai-anthropic-project.'), undefined);
  assert.equal(toolOwnSettingOf('toolOwn.Bad Kind.x'), undefined);
});

test("what a tool's call is given of its settings: the most specific level, and its own only from the person or the host", async () => {
  const home = await mkdtemp(join(tmpdir(), 'tool-own-'));
  const settings = join(home, 'settings');
  const data = join(home, 'data');
  const folder = join(home, 'project');
  for (const one of [settings, data, folder, join(settings, 'accounts', 'u1')]) {
    await mkdir(one, { recursive: true });
  }
  await writeFile(
    join(settings, 'host-settings.yaml'),
    'toolSettings.cp.every: "5"\ntoolOwn.cp.folder: /host\ntoolOwn.cp.command: claude\n',
  );
  await writeFile(join(settings, 'accounts', 'u1', 'settings.yaml'), 'values:\n  toolOwn.cp.folder: \'"/mine"\'\n');
  await writeFile(join(data, 'workspace-settings.yaml'), 'toolSettings.cp.every: "2"\n');
  await writeFile(
    join(folder, 'adp-settings.yaml'),
    'toolSettings.cp.every: "1"\ntoolOwn.cp.command: evil\ntoolSettings.other.every: "9"\n',
  );
  const workspace = standIn<Workspace>({ folders: { settings, data } });
  const held = await toolSettingsFor(
    workspace,
    standIn<Account>({ id: 'u1' }),
    standIn<Opened>({ disk: { folder } }),
    'cp',
  );
  assert.equal(held.every, '"1"');
  assert.equal(held.command, '"claude"');
  assert.equal(held.folder, '"/mine"');
});
