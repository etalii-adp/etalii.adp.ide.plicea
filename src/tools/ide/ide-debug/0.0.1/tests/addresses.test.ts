/* The files of a program that is debugged: named by their address in the project between a page and the service, and
   by their path on the computer to the debugger, also where the program is in a folder a link leads to. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pathOf, withAddress } from '../sessions';

test('a file of the project is at its address from the root folder', () => {
  const home = { root: '/git/atlas', at: '' };
  assert.equal(pathOf(home, 'src/main.rs'), '/git/atlas/src/main.rs');
  assert.deepEqual(withAddress(home, { path: '/git/atlas/src/main.rs' }), {
    path: '/git/atlas/src/main.rs',
    address: 'src/main.rs',
  });
  assert.equal(withAddress(home, undefined), undefined);
  assert.throws(() => pathOf(home, '../other/main.rs'), /no address of a file/);
});

test('a file under a link is at the link in the project, and in the folder the link leads to on the computer', () => {
  const home = { root: 'C:\\git\\meter-hub', at: 'applications/hub' };
  assert.equal(pathOf(home, 'applications/hub/src/main.rs'), 'C:\\git\\meter-hub\\src\\main.rs');
  assert.deepEqual(withAddress(home, { path: 'c:\\git\\meter-hub\\src\\main.rs' }), {
    path: 'c:\\git\\meter-hub\\src\\main.rs',
    address: 'applications/hub/src/main.rs',
  });
  /* a file of the rest of the project is none of the program's, nor is a source of the system in the project */
  assert.equal(pathOf(home, 'src/main.rs'), undefined);
  assert.equal(pathOf(home, 'applications/hub-two/main.rs'), undefined);
  assert.deepEqual(withAddress(home, { path: 'C:\\rust\\std.rs' }), { path: 'C:\\rust\\std.rs', address: undefined });
});
