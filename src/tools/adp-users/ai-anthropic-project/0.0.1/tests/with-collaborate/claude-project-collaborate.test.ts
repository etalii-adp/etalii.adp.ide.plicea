/* A Claude project item shared with others (etalii.adp spec 119, FR-036, T035): what is shared is the item's file, the
   project it names and nothing else; each participant reads the project's threads with the source and the key their
   own settings give them, and no key or thread travels with the document. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import type { ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { withChosen } from '../../document';
import { newExampleFile } from '../../disk/starter';
import { sourceFor } from '../../service/calls/source';
import { fixtureIo } from '../fixture-io';
import { insideOf } from '../../../../../../../test/support/stand-in';

const FILE = withChosen(newExampleFile('Planning viewer'), { id: 'proj_01', name: 'Roadmap' });

test('the shared form of a Claude project item is its text, and the text comes back as it was', () => {
  const form = sharedFormOf('ai-anthropic-project');
  assert.ok(form, 'the Claude project viewer shares its items');
  assert.equal(form.fileKind, 'adp/ai-anthropic-project@0.0.1');
  const shared = form.sharedOf(FILE, undefined);
  assert.equal(form.docOf(shared), FILE);
  const welcome = form.welcomeText(
    { header: [], id: 'i1', name: 'Planning viewer', kind: 'ai-anthropic-project' },
    shared,
  );
  assert.ok(welcome.includes('proj_01'));
  assert.ok(!/sk-ant|secret|apiKey|complianceKey/i.test(welcome));
});

/* a participant's host: their own account, settings and keys */
const participant = (account: string, key: string): ToolServiceHost => ({
  item: 'i1',
  project: 'p1',
  account,
  secret: name => Promise.resolve(name === 'complianceKey' ? key : undefined),
  setting: name => Promise.resolve(name === 'source' ? 'compliance' : undefined),
  settingOf: () => Promise.resolve(undefined),
  kept: () => Promise.resolve(null),
  keep: () => Promise.resolve(undefined),
  forget: () => Promise.resolve(undefined),
  push: () => undefined,
  offered: { ownComputer: true, online: false, processes: true, network: true },
  io: () => fixtureIo(),
});

test('two participants each read the project with their own key', async () => {
  const one = await sourceFor(participant('alice', 'sk-ant-admin-alice'));
  const other = await sourceFor(participant('bob', 'sk-ant-admin-bob'));
  assert.notEqual(one.source, other.source);
  const keyOf = (chosen: typeof one): string => insideOf<{ key: string }>(chosen.source).key;
  assert.deepEqual([keyOf(one), keyOf(other)], ['sk-ant-admin-alice', 'sk-ant-admin-bob']);
});
