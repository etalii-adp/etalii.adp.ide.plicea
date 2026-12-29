/* What a tool was called before it had one id, the name of its folder (29 December 2026): settings that were kept
   under the short name hold still, and so does a package that was made with it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { saidNow } from '../../src/core/loader/package-said';
import { knowFormerly, settingsNow, typeNow } from '../../src/core/platform/formerly';
import type { ToolShared } from '../../src/core/platform/kind';
import { standIn } from '../support/stand-in';

knowFormerly([{ name: 'test-formerly', formerly: ['testformerly', 'tested'] }]);

test('a type a tool had before is read as the one it has, with its version', () => {
  assert.equal(typeNow('adp/tested'), 'adp/test-formerly');
  assert.equal(typeNow('adp/testformerly@0.0.1'), 'adp/test-formerly@0.0.1');
  assert.equal(typeNow('adp/test-other'), 'adp/test-other');
});

test('a setting kept under a former name is the one of the tool now, and the one kept under its id holds over it', () => {
  assert.deepEqual(
    settingsNow({
      'toolSettings.testformerly.size': 4,
      'toolSettings.test-formerly.size': 5,
      'tools.tested': false,
      'toolVersions.testformerly': '0.2.0',
      'toolSecrets.testformerly.token': 'kept',
      'toolSettings.other.testformerly': 'as it is',
      theme: 'dark',
    }),
    {
      'toolSettings.test-formerly.size': 5,
      'tools.test-formerly': false,
      'toolVersions.test-formerly': '0.2.0',
      'toolSecrets.test-formerly.token': 'kept',
      'toolSettings.other.testformerly': 'as it is',
      theme: 'dark',
    },
  );
});

test('a package that was made with a short name beside the id is read as one made now', () => {
  const kind = { name: 'testformerly', called: 'test-formerly', label: 'Test', formerly: ['tested'] };
  assert.deepEqual(saidNow('test-formerly', standIn<ToolShared>({ kind })), {
    kind: { name: 'test-formerly', label: 'Test', formerly: ['testformerly', 'tested'] },
  });
  assert.deepEqual(saidNow('test-formerly', standIn<ToolShared>({ named: { name: 'testformerly', label: 'Test' } })), {
    named: { name: 'test-formerly', label: 'Test', says: 'testformerly', formerly: ['testformerly'] },
  });
});

test('a package made now is read as it is', () => {
  const said = standIn<ToolShared>({ kind: { name: 'test-formerly', label: 'Test' } });
  assert.equal(saidNow('test-formerly', said), said);
});
