/* What SNMP Devices knows without a device: numbers and values as people read them, MIB files, the interfaces and how
   fast they are, the edits of the document, what is wrong with one, and how it is shared. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDocument, type Held, type SnmpDocument } from '../document';
import { leftOf, type Change } from '../format/changes';
import {
  addDevice,
  addWatch,
  importMib,
  MOST_RECORDED,
  record,
  removeDevice,
  removeModule,
  setDevice,
  setSetting,
  setWatch,
} from '../format/edits';
import { findingsOf, readsSnmp } from '../format/findings';
import { calledAs, mibOf, numbered } from '../format/mib';
import { liveOids, PORT, portsOf, trafficOf, type Sample } from '../format/ports';
import { docOf, lines, needsIds, sharedOf } from '../format/sharing';
import { fits, isSame, rateOf, ROW_STATUS, said, valueFrom } from '../format/values';
import { nth } from '../../../../../core/platform/present';

/* the orders Collaborate gives, where nothing was shared before */
const ordersOf = (ids: readonly string[]): number[] => ids.map((_, at) => at + 1);

const MODULE = `
EXAMPLE-MIB DEFINITIONS ::= BEGIN
IMPORTS
    MODULE-IDENTITY, OBJECT-TYPE, Integer32, enterprises FROM SNMPv2-SMI
    TEXTUAL-CONVENTION, RowStatus FROM SNMPv2-TC;

example MODULE-IDENTITY
    LAST-UPDATED "202612260000Z"
    ORGANIZATION "Example"
    CONTACT-INFO "nobody@example.com"
    DESCRIPTION  "A module for a test."  -- with a remark
    ::= { enterprises 99999 }

FanState ::= TEXTUAL-CONVENTION
    STATUS current
    DESCRIPTION "How a fan is."
    SYNTAX INTEGER { off(1), slow(2), fast(3) }

fanTable OBJECT-TYPE
    SYNTAX SEQUENCE OF FanEntry
    MAX-ACCESS not-accessible
    STATUS current
    DESCRIPTION "The fans."
    ::= { example 1 }
fanEntry OBJECT-TYPE
    SYNTAX FanEntry
    MAX-ACCESS not-accessible
    STATUS current
    DESCRIPTION "A fan."
    INDEX { fanIndex }
    ::= { fanTable 1 }
FanEntry ::= SEQUENCE { fanIndex Integer32, fanState FanState }
fanIndex OBJECT-TYPE
    SYNTAX Integer32 (1..16)
    MAX-ACCESS not-accessible
    STATUS current
    DESCRIPTION "Which fan."
    ::= { fanEntry 1 }
fanState OBJECT-TYPE
    SYNTAX FanState
    MAX-ACCESS read-write
    STATUS current
    DESCRIPTION "How it turns."
    ::= { fanEntry 2 }
elsewhere OBJECT IDENTIFIER ::= { unheardOf 3 }
END`;

test('an object is named as people do, and one that is no name says what it may be', () => {
  const mib = mibOf(emptyDocument());
  assert.equal(numbered(mib, 'sysName'), '1.3.6.1.2.1.1.5.0');
  assert.equal(numbered(mib, 'IF-MIB::ifAlias.3'), '1.3.6.1.2.1.31.1.1.1.18.3');
  assert.equal(numbered(mib, '.1.3.6.1.2.1.1.5.0'), '1.3.6.1.2.1.1.5.0');
  assert.equal(calledAs(mib, '1.3.6.1.2.1.2.2.1.8.12'), 'ifOperStatus.12');
  assert.throws(() => numbered(mib, 'ifAlias'), /for every row/);
  assert.throws(() => numbered(mib, 'nothingLikeIt'), /neither the name of an object nor a number/);
});

test('a value is said by what its object says of it, and read from what a person types', () => {
  const state = { is: 'integer', values: 'up=1, down=2' };
  assert.match(said({ type: 'integer', value: '2' }, state), /down/);
  assert.equal(valueFrom('integer', 'Down', state), '2');
  assert.equal(valueFrom('hex', '02005e005301'), '02:00:5e:00:53:01');
  assert.throws(() => valueFrom('integer', 'sideways', state));
  assert.throws(() => valueFrom('address', '300.1.1.1'));
  assert.match(said({ type: 'counter', value: '1234567' }), /^1.234.567$/);
  assert.equal(isSame({ type: 'text', value: 'ab' }, { type: 'hex', value: '61:62' }), true);
  /* a row that was asked to be made is active from then on, and one that was asked away is not there */
  const row = { values: ROW_STATUS };
  assert.equal(fits({ type: 'integer', value: '4' }, { type: 'integer', value: '1' }, row), true);
  assert.equal(fits({ type: 'integer', value: '6' }, { type: 'none', value: '' }, row), true);
});

test('a counter that went round goes on rising, and one that began again says nothing', () => {
  const at = (seconds: number, value: string, type: 'counter' | 'counter64' = 'counter') => ({
    at: seconds * 1000,
    value: { type, value },
  });
  assert.equal(rateOf(at(0, '1000'), at(10, '3000')), 200);
  assert.equal(rateOf(at(0, '4294967000'), at(10, '704')), 100);
  assert.equal(rateOf(at(0, '9000', 'counter64'), at(10, '5', 'counter64')), undefined);
});

test('a MIB file adds its objects by their names, and says which name it starts from is not known', () => {
  const doc = emptyDocument();
  const read = importMib(doc, MODULE);
  assert.equal(read.module, 'EXAMPLE-MIB');
  assert.deepEqual(
    read.missing.map(one => one.name),
    ['unheardOf'],
  );
  const mib = mibOf(doc);
  const state = mib.named('fanState');
  assert.equal(state?.oid, '1.3.6.1.4.1.99999.1.1.2');
  assert.equal(state.access, 'write');
  assert.equal(state.values, 'off=1, slow=2, fast=3');
  assert.equal(mib.named('fanTable')?.is, 'table');
  /* a setting of it is typed by its name */
  assert.equal(setSetting(doc, 'd', 'fanState.3', 'fast').value, '3');
  /* reading it again puts nothing in twice, and it can be taken away */
  const count = doc.objects?.length;
  importMib(doc, MODULE);
  assert.equal(doc.objects?.length, count);
  removeModule(doc, 'EXAMPLE-MIB');
  assert.equal(doc.objects, undefined);
  assert.throws(() => importMib(doc, 'no module at all'));
});

test('the interfaces are made of both tables, with the wide counters where there are any', () => {
  const values = new Map<string, Held>();
  const put = (oid: string, type: Held['type'], value: string): void => {
    values.set(oid, { oid, type, value });
  };
  for (const [index, admin, oper] of [
    ['1', '1', '1'],
    ['2', '1', '2'],
    ['10', '2', '2'],
  ] as const) {
    put(`${PORT.descr}.${index}`, 'text', `eth${index}`);
    put(`${PORT.type}.${index}`, 'integer', '6');
    put(`${PORT.admin}.${index}`, 'integer', admin);
    put(`${PORT.oper}.${index}`, 'integer', oper);
  }
  put(`${PORT.speedM}.1`, 'gauge', '10000');
  put(`${PORT.name}.1`, 'text', 'Te1');
  const ports = portsOf(values);
  assert.deepEqual(
    ports.map(one => [one.index, one.name, one.lamp]),
    [
      ['1', 'Te1', 'up'],
      ['2', 'eth2', 'down'],
      ['10', 'eth10', 'off'],
    ],
  );
  assert.equal(nth(ports, 0).speed, 1e10);
  assert.ok(liveOids(values, ports).every(oid => values.has(oid)));
  const samples = new Map<string, Sample[]>([
    [`${PORT.inOctets}.1`, [0, 1].map(at => ({ at: at * 1000, value: { type: 'counter', value: '7' } }))],
    [
      `${PORT.inOctets64}.1`,
      [0, 1].map(at => ({ at: at * 1000, value: { type: 'counter64', value: String(at * 125) } })),
    ],
  ]);
  assert.deepEqual(trafficOf(samples, '1').into, [{ at: 1000, value: 1000 }]);
});

test('the file says only what does not hold anyway, and a device goes with all that is of it', () => {
  const doc = emptyDocument();
  const device = addDevice(doc, 'Switch');
  setDevice(device, { host: '192.0.2.1', port: 161, version: '2c', community: 'public', writes: false });
  assert.deepEqual(device, { id: device.id, name: 'Switch', host: '192.0.2.1' });
  assert.throws(() => {
    setDevice(device, { name: ' ' });
  });
  assert.throws(() => setSetting(doc, device.id, 'ifOperStatus.1', 'up'), /can be read and not changed/);
  setSetting(doc, device.id, 'sysName', 'one');
  setSetting(doc, device.id, 'sysName', 'two');
  assert.equal(doc.settings?.length, 1);
  assert.equal(nth(doc.settings, 0).value, 'two');
  const watch = addWatch(doc, device.id, 'ifHCInOctets.1', { name: 'In' });
  assert.equal(watch.as, 'rate', 'how high a counter stands says nothing');
  setWatch(watch, { name: '', as: 'value' });
  assert.deepEqual(Object.keys(watch).sort(), ['device', 'id', 'oid']);
  record(
    doc,
    device.id,
    '2026-12-26T12:00:00Z',
    Array.from({ length: MOST_RECORDED + 5 }, (_, at) => ({ oid: `1.3.${at}`, type: 'integer', value: '1' })),
  );
  assert.equal(doc.recorded?.[0]?.values.length, MOST_RECORDED);
  removeDevice(doc, device.id);
  assert.deepEqual(doc, { snmp: 1, devices: [] });
});

test('what a setting that is gone left on a device is what was there before the first change of it', () => {
  const change = (id: string, before: string, after: string, more: Partial<Change> = {}): Change => ({
    id,
    device: 'd',
    oid: '1.3.6.1.2.1.1.5.0',
    type: 'text',
    before: { type: 'text', value: before },
    after: { type: 'text', value: after },
    when: '2026-12-26T12:00:00Z',
    state: 'made',
    ...more,
  });
  const two = [change('1', 'a', 'b'), change('2', 'b', 'c')];
  assert.equal(nth(leftOf(two, []), 0).before.value, 'a');
  assert.deepEqual(leftOf(two, [{ id: 's', device: 'd', oid: '1.3.6.1.2.1.1.5.0', type: 'text', value: 'c' }]), []);
  assert.deepEqual(leftOf([change('1', 'a', 'b', { state: 'undone' })], []), []);
  assert.deepEqual(leftOf([change('1', 'a', 'b', { left: true })], []), []);
});

test('what is wrong with a document is found, a community that is a secret in the file among it', () => {
  assert.equal(readsSnmp(emptyDocument()), undefined);
  assert.ok(readsSnmp({ snmp: 1, devices: [{ id: 'd' }] }));
  assert.ok(readsSnmp({ snmp: 1 }));
  const doc: SnmpDocument = {
    snmp: 1,
    devices: [{ id: 'd', name: 'Switch', host: '192.0.2.1', community: 'between-us', port: 99_999 }],
    settings: [{ id: 's', device: 'gone', oid: '1.3.6.1.2.1.1.5.0', type: 'text', value: 'x' }],
  };
  const messages = findingsOf(doc).map(one => one.message);
  assert.ok(messages.some(one => one.includes('set it as a secret')));
  assert.ok(messages.some(one => one.includes('99999')));
  assert.ok(messages.length >= 3, 'the setting of a device that is gone is not found');
  assert.ok(!messages.some(one => one.includes('between-us')), 'the secret is said');
});

test('a document is shared line by line, and comes back the same', () => {
  const doc = emptyDocument();
  const device = addDevice(doc, 'Switch', { host: '192.0.2.1' });
  addDevice(doc, 'Router');
  setSetting(doc, device.id, 'sysName', 'one', { note: 'why' });
  addWatch(doc, device.id, 'sysUpTime');
  assert.equal(needsIds(doc), false);
  const shared = sharedOf(ordersOf, doc);
  const back = shared.objects.map(one => lines.objectOf(lines.lineOf(one)));
  const isThere = <T>(one: T | undefined): one is T => one !== undefined;
  assert.ok(back.every(isThere));
  assert.deepEqual(docOf({ objects: back.filter(isThere) }), doc);
  assert.equal(lines.objectOf('{"id":"n.x","t":"n","order":1,"name":"x","script":"y"}'), undefined);
  assert.equal(lines.objectOf('nothing'), undefined);
});
