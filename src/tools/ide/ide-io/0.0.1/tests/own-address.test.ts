/* Which addresses are of a network of one's own: a tool that runs for others calls none of them. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isOwnAddress } from '../service/net';

test('the addresses of a private network, this computer and the link are its own', () => {
  for (const own of [
    ...['0.0.0.0', '10.0.0.1', '10.255.255.255', '100.64.0.1', '127.0.0.1', '169.254.169.254', '172.16.0.1'],
    ...['172.31.255.255', '192.0.0.8', '192.168.1.1', '198.18.0.1', '198.19.255.255', '224.0.0.1', '255.255.255.255'],
    ...['::1', '::', '::ffff:10.0.0.1', '64:ff9b::1', '64:ff9b:1::1', '2002::1', 'fc00::1', 'fd12::1', 'fe80::1%eth0'],
    ...['fec0::1', 'ff02::1'],
  ]) {
    assert.equal(isOwnAddress(own), true, own);
  }
});

test('a public address is not', () => {
  for (const open of ['1.1.1.1', '9.255.255.255', '11.0.0.1', '100.128.0.1', '172.32.0.1', '192.0.1.1', '198.20.0.1']) {
    assert.equal(isOwnAddress(open), false, open);
  }
  for (const open of ['2606:4700::1111', '::ffff:1.1.1.1']) {
    assert.equal(isOwnAddress(open), false, open);
  }
});
