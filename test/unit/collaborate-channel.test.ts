/* How the pages of a collaboration reach each other (spec 102, research R1, R2, R11): the room's name is its password,
   the identity is one of this page alone, STUN comes from the settings, and a TURN server is used only where one is
   set (FR-041, FR-042, FR-044). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP_ID, DEFAULT_CONNECTING, DEFAULT_STUN, roomConfig } from '../../src/core/storage/collaborate/wire';

test('a room is joined with its name as password, an identity of this page alone, and the STUN servers of the settings', () => {
  const config = roomConfig('room-name-0123456789ab', DEFAULT_CONNECTING);
  assert.equal(config.appId, APP_ID);
  assert.equal(config.password, 'room-name-0123456789ab');
  assert.equal(config.identity, 'none');
  assert.deepEqual(config.rtcConfig.iceServers, [{ urls: [...DEFAULT_STUN] }]);
  assert.ok(!('turnConfig' in config));
});

test('a TURN server is used where one is set', () => {
  const turn = { urls: 'turn:turn.example.org:3478', username: 'u', credential: 'c' };
  const config = roomConfig('r', { stun: [], turn });
  assert.deepEqual(config.turnConfig, [turn]);
  /* no STUN server set: none at all, since a browser refuses one without an address */
  assert.deepEqual(config.rtcConfig.iceServers, []);
});
