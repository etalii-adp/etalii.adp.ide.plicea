/* What SNMP Devices does with a device: it reads it, says how the settings of the document stand, applies them, and
   takes back and makes again what it applied. The device is one of the test, on this computer (snmp-device.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolDeclaring, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { callsOf } from '../../../../ide/ide-io/0.0.1/service/calls-of';
import type { SnmpDocument } from '../document';
import type { Applied, Change, Compared } from '../format/changes';
import { setSetting } from '../format/edits';
import { calls } from '../service/calls/calls';
import type { Reading } from '../service/calls/reading';
import { snmpDevice, switchOf, type SnmpDevice } from './snmp-device';
import { leading, nth } from '../../../../../core/platform/present';

const NAME = '1.3.6.1.2.1.1.5.0';
const CONTACT = '1.3.6.1.2.1.1.4.0';

interface Bench {
  readonly device: SnmpDevice;
  readonly doc: SnmpDocument;
  readonly host: ToolServiceHost;
  readonly pushed: string[];
  make: <R>(name: string, args?: Record<string, unknown>) => Promise<R>;
}
async function bench(more: Partial<SnmpDocument['devices'][number]> = {}, online = false): Promise<Bench> {
  const device = await snmpDevice(switchOf(4));
  const doc: SnmpDocument = {
    snmp: 1,
    devices: [
      {
        id: 'd1',
        name: 'Switch',
        host: '127.0.0.1',
        port: device.port,
        writeCommunity: 'private',
        writes: true,
        ...more,
      },
    ],
  };
  const kept = new Map<string, string>();
  const pushed: string[] = [];
  const host: ToolServiceHost = {
    item: 'item',
    project: 'project',
    account: 'someone',
    secret: () => Promise.resolve(undefined),
    setting: () => Promise.resolve(undefined),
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
    push: topic => {
      pushed.push(topic);
    },
    offered: { ownComputer: !online, online, processes: !online, network: true },
    io: (tool: ToolDeclaring) => callsOf(tool) as ReturnType<ToolServiceHost['io']>,
    document: () => Promise.resolve(JSON.stringify(doc)),
  };
  return {
    device,
    doc,
    host,
    pushed,
    make: async <R>(name: string, args: Record<string, unknown> = {}) =>
      (await (calls[name] as ToolCall).run(args, host)) as R,
  };
}

test('a device is read by the names of its objects and by their numbers, and walked whole', async () => {
  for (const version of ['1', '2c'] as const) {
    const { device, make } = await bench({ version });
    try {
      const reading = await make<Reading>('read', { objects: ['sysName', 'ifAlias.1', '1.3.6.1.2.1.1.99.0'] });
      assert.deepEqual(
        reading.values.map(one => [one.type, one.value]),
        [
          ['text', 'switch-1'],
          ['text', 'Uplink'],
          ['none', ''],
        ],
      );
      const table = await make<Reading>('walk', { from: 'ifTable' });
      assert.equal(table.values.length, 4 * 12);
      assert.equal(table.cut, undefined);
      assert.equal((await make<Reading>('walk', { from: 'ifTable', most: 5 })).cut, true);
    } finally {
      device.close();
    }
  }
});

test('settings are compared, applied, taken back and made again, each with what was there before', async () => {
  const { device, doc, make, pushed } = await bench();
  try {
    setSetting(doc, 'd1', NAME, 'core-1');
    setSetting(doc, 'd1', CONTACT, 'network@example.com');
    const compared = await make<Compared[]>('compare');
    assert.deepEqual(
      compared.map(one => [one.called, one.standing, one.now?.value]),
      [
        ['sysName.0', 'differs', 'switch-1'],
        ['sysContact.0', 'same', 'network@example.com'],
      ],
    );
    const applied = await make<Applied[]>('apply');
    assert.deepEqual(
      applied.map(one => [one.called, one.ok, one.before?.value, one.after?.value]),
      [['sysName.0', true, 'switch-1', 'core-1']],
    );
    assert.equal(device.values.get(NAME)?.value, 'core-1');
    assert.deepEqual(pushed, ['changed']);
    assert.deepEqual(await make('apply'), [], 'a device that is as it should be is changed again');

    const [change] = leading(await make<Change[]>('journal'), 1);
    await make('take_back', { change: change.id });
    assert.equal(device.values.get(NAME)?.value, 'switch-1');
    await assert.rejects(make('take_back', { change: change.id }), /taken back already/);
    await make('make_again', { change: change.id });
    assert.equal(device.values.get(NAME)?.value, 'core-1');

    device.values.set(NAME, { tag: 'text', value: 'another', writes: true });
    await assert.rejects(make('take_back', { change: change.id }), /something else changed it since/);
    assert.equal(device.values.get(NAME)?.value, 'another');
  } finally {
    device.close();
  }
});

test('a setting that is undone in the document is left on the device, until Apply puts back what was there', async () => {
  const { device, doc, make } = await bench();
  try {
    setSetting(doc, 'd1', NAME, 'core-1');
    await make('apply');
    doc.settings = [];
    const [left] = leading(await make<Compared[]>('compare'), 1);
    assert.deepEqual([left.standing, left.now?.value, left.wanted.value], ['left', 'core-1', 'switch-1']);
    await make('apply');
    assert.equal(device.values.get(NAME)?.value, 'switch-1');
    assert.deepEqual(await make('compare'), []);

    /* and one a person chose to leave is said no more of */
    setSetting(doc, 'd1', NAME, 'core-2');
    await make('apply');
    doc.settings = [];
    assert.equal((await make<Compared[]>('compare')).length, 1);
    await make('let_go', { device: 'd1', oid: NAME });
    assert.deepEqual(await make('compare'), []);
    assert.equal(device.values.get(NAME)?.value, 'core-2');
  } finally {
    device.close();
  }
});

test('one object a device refuses keeps none of the others from it, and is said', async () => {
  const { device, doc, make } = await bench();
  try {
    device.values.set(CONTACT, { tag: 'text', value: 'network@example.com' });
    setSetting(doc, 'd1', CONTACT, 'me@example.com');
    setSetting(doc, 'd1', NAME, 'core-1');
    const applied = await make<Applied[]>('apply');
    assert.deepEqual(
      applied.map(one => [one.called, one.ok]),
      [
        ['sysContact.0', false],
        ['sysName.0', true],
      ],
    );
    assert.ok(nth(applied, 0).why);
    assert.equal((await make<Change[]>('journal')).length, 1);
  } finally {
    device.close();
  }
});

test('a device that a person did not allow changes on is not sent one', async () => {
  const { device, doc, make } = await bench({ writes: undefined });
  try {
    setSetting(doc, 'd1', NAME, 'core-1');
    await assert.rejects(make('apply', { device: 'Switch' }), /may not be changed from here/);
    await assert.rejects(make('apply'), /Allow Changes/);
    assert.equal(device.sets(), 0);
  } finally {
    device.close();
  }
});

test('a device that knows another community for changes than the document says is not changed, and that is said', async () => {
  const { device, doc, make } = await bench({ writeCommunity: 'wrong', timeout: 0.2 });
  try {
    setSetting(doc, 'd1', NAME, 'core-1');
    await assert.rejects(make('apply'), /does not know the community for changes/);
    assert.equal(device.sets(), 0);
  } finally {
    device.close();
  }
});

test('a secret community is used in the place of that of the document, and is never answered', async () => {
  const { device, doc, make } = await bench({ community: 'wrong', timeout: 0.2 });
  try {
    await assert.rejects(make('read', { objects: ['sysName'] }), /answer/);
    assert.deepEqual(await make('set_secret', { device: 'd1', secret: 'community', value: 'public' }), [
      'd1.community',
    ]);
    assert.equal(nth((await make<Reading>('read', { objects: ['sysName'] })).values, 0).value, 'switch-1');
    assert.doesNotMatch(JSON.stringify(await make('state')), /public/);
    /* the address stands in the document, which others change: the secret does not go to another one */
    nth(doc.devices, 0).host = 'localhost';
    await assert.rejects(make('read', { objects: ['sysName'] }), /were set for 127\.0\.0\.1/);
  } finally {
    device.close();
  }
});

test('the online version asks no device, and says where one can be asked', async () => {
  const { device, make } = await bench({}, true);
  try {
    assert.equal((await make<{ reaches: boolean }>('state')).reaches, false);
    await assert.rejects(make('read', { objects: ['sysName'] }), /on your computer/);
  } finally {
    device.close();
  }
});
