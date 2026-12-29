/* Which release of netcoredbg is downloaded for a system, and the version netcoredbg says it is (debug-install.ts). The
   download itself is tested with the settings of programs (src/tools/ide/ide-io/0.0.1/tests/programs.test.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { debuggerAsset, debuggerVersion } from '../debug-install';

test('a release of netcoredbg is taken for the system the program runs on, where one is made for it', () => {
  assert.equal(debuggerAsset('win32', 'x64'), 'netcoredbg-win64.zip');
  assert.equal(debuggerAsset('linux', 'x64'), 'netcoredbg-linux-amd64.tar.gz');
  assert.equal(debuggerAsset('linux', 'arm64'), 'netcoredbg-linux-arm64.tar.gz');
  assert.equal(debuggerAsset('darwin', 'x64'), 'netcoredbg-osx-amd64.tar.gz');
  assert.equal(debuggerAsset('darwin', 'arm64'), undefined);
  assert.equal(debuggerVersion('NET Core debugger 3.2.0-1 (9744e1f, Release)\n\nCopyright'), '3.2.0-1');
  assert.equal(debuggerVersion('something else'), '');
});
