/* A device that answers SNMP for the tests: versions 1 and 2c over UDP on this computer, with the values it is given.
   It is written apart from the tool's own protocol, so that a mistake there is not made here too, and it imports
   nothing of the project, so that the browser tests run it as it is. */
import { createSocket } from 'node:dgram';
import { leading, nth, present } from '../../../../../core/platform/present.ts';

/** A value of the device: its tag of SNMP, and what it is. */
export interface DeviceValue {
  readonly tag: 'integer' | 'text' | 'hex' | 'oid' | 'counter' | 'gauge' | 'ticks' | 'counter64';
  readonly value: string;
  /** whether it can be changed */
  readonly writes?: boolean;
}
export interface SnmpDevice {
  readonly port: number;
  readonly values: Map<string, DeviceValue>;
  /** how many requests to change something it was sent */
  readonly sets: () => number;
  close: () => void;
}
const TAGS: Readonly<Record<DeviceValue['tag'], number>> = {
  integer: 2,
  text: 4,
  hex: 4,
  oid: 6,
  counter: 0x41,
  gauge: 0x42,
  ticks: 0x43,
  counter64: 0x46,
};
const NEXT = 0xa1;
const SET = 0xa3;
const BULK = 0xa5;
const NOT_THERE = 0x81;
const END = 0x82;
const NOT_WRITABLE = 17;
const NO_SUCH_NAME = 2;

const long = (length: number): number[] =>
  length < 128 ? [length] : length < 256 ? [0x81, length] : [0x82, length >> 8, length & 255];
const tagged = (tag: number, body: Uint8Array): Buffer =>
  Buffer.concat([Buffer.from([tag, ...long(body.length)]), body]);
const whole = (number: bigint): Buffer => {
  const octets: number[] = [];
  let rest = number;
  do {
    octets.unshift(Number(rest & 255n));
    rest >>= 8n;
  } while (rest !== 0n && rest !== -1n);
  if (number >= 0n && nth(octets, 0) > 127) {
    octets.unshift(0);
  }
  if (number < 0n && nth(octets, 0) < 128) {
    octets.unshift(255);
  }
  return Buffer.from(octets);
};
const numberOf = (body: Uint8Array): bigint =>
  body.reduce((sum, octet, at) => (sum << 8n) | BigInt(at || octet < 128 ? octet : octet - 256), 0n);
function octetsOf(oid: string): Buffer {
  const [first, second, ...rest] = leading(oid.split('.').map(Number), 2);
  return Buffer.from(
    [first * 40 + second, ...rest].flatMap(part => {
      const octets = [part % 128];
      for (let left = Math.floor(part / 128); left; left = Math.floor(left / 128)) {
        octets.unshift(128 + (left % 128));
      }
      return octets;
    }),
  );
}
function oidOf(body: Uint8Array): string {
  const parts: number[] = [];
  let part = 0;
  for (const octet of body) {
    part = part * 128 + (octet & 127);
    if (octet < 128) {
      parts.push(part);
      part = 0;
    }
  }
  return [Math.min(2, Math.floor(nth(parts, 0) / 40)), nth(parts, 0) % 40, ...parts.slice(1)].join('.');
}
/* the elements of a sequence, each with its tag */
function partsOf(data: Uint8Array): Array<{ tag: number; body: Uint8Array }> {
  const parts: Array<{ tag: number; body: Uint8Array }> = [];
  for (let at = 0; at < data.length;) {
    const tag = nth(data, at);
    let length = nth(data, at + 1);
    at += 2;
    if (length > 127) {
      const size = length & 127;
      length = data.slice(at, at + size).reduce((sum, octet) => sum * 256 + octet, 0);
      at += size;
    }
    parts.push({ tag, body: data.slice(at, at + length) });
    at += length;
  }
  return parts;
}
const written = ({ tag, value }: DeviceValue): Buffer =>
  tagged(
    TAGS[tag],
    tag === 'text'
      ? Buffer.from(value)
      : tag === 'hex'
        ? Buffer.from(value.replaceAll(':', ''), 'hex')
        : tag === 'oid'
          ? octetsOf(value)
          : whole(BigInt(value)),
  );
const readOf = (tag: DeviceValue['tag'], body: Uint8Array): string =>
  tag === 'text'
    ? Buffer.from(body).toString()
    : tag === 'hex'
      ? (Buffer.from(body).toString('hex').match(/../g) ?? []).join(':')
      : tag === 'oid'
        ? oidOf(body)
        : String(numberOf(body));
const inOrder = (a: string, b: string): number => {
  const [one, other] = [a.split('.').map(Number), b.split('.').map(Number)];
  const at = one.findIndex((part, each) => part !== other[each]);
  return at < 0 ? one.length - other.length : (one[at] ?? -1) - (other[at] ?? -1);
};

/** Starts a device with some values, which is read with the community public and changed with private. */
export async function snmpDevice(given: Readonly<Record<string, DeviceValue>>, port = 0): Promise<SnmpDevice> {
  const values = new Map(Object.entries(given));
  let sets = 0;
  const socket = createSocket('udp4');
  const answer = (data: Uint8Array): Buffer | undefined => {
    const [version, community, asked] = leading(partsOf(nth(partsOf(data), 0).body), 3);
    const [id, first, second, binds] = leading(partsOf(asked.body), 4);
    const name = Buffer.from(community.body).toString();
    if (name !== 'private' && (name !== 'public' || asked.tag === SET)) {
      return undefined;
    }
    const isFirst = numberOf(version.body) === 0n;
    const wanted = partsOf(binds.body).map(one => partsOf(one.body));
    const names = wanted.map(parts => oidOf(nth(parts, 0).body));
    const next = (oid: string): string | undefined =>
      [...values.keys()].sort(inOrder).find(one => inOrder(one, oid) > 0);
    let error = 0;
    let index = 0;
    const said: Buffer[] = [];
    const say = (oid: string, value: Buffer): void => {
      said.push(tagged(0x30, Buffer.concat([tagged(6, octetsOf(oid)), value])));
    };
    const sayOf = (oid: string | undefined, instead: string, missing: number, at: number): void => {
      const value = oid === undefined ? undefined : values.get(oid);
      if (oid !== undefined && value) {
        say(oid, written(value));
      } else if (isFirst) {
        error ||= NO_SUCH_NAME;
        index ||= at + 1;
      } else {
        say(instead, Buffer.from([missing, 0]));
      }
    };
    if (asked.tag === SET) {
      sets++;
      const refused = names.findIndex(oid => !values.get(oid)?.writes);
      if (refused >= 0) {
        error = isFirst ? NO_SUCH_NAME : NOT_WRITABLE;
        index = refused + 1;
      } else {
        names.forEach((oid, at) => {
          const was = values.get(oid);
          if (was) {
            values.set(oid, { ...was, value: readOf(was.tag, present(nth(wanted, at)[1], 'wanted[at][1]').body) });
          }
        });
      }
    } else if (asked.tag === BULK) {
      let from: string | undefined = names[0];
      for (let left = Number(numberOf(second.body)); left > 0 && from !== undefined; left--) {
        const found: string | undefined = next(from);
        sayOf(found, from, END, 0);
        from = found;
      }
    } else {
      names.forEach((oid, at) => {
        sayOf(asked.tag === NEXT ? next(oid) : oid, oid, asked.tag === NEXT ? END : NOT_THERE, at);
      });
    }
    const back = error || asked.tag === SET ? binds.body : Buffer.concat(said);
    /* a request for many says other things in these places, so what it asked is not read as an error */
    void first;
    return tagged(
      0x30,
      Buffer.concat([
        tagged(2, version.body),
        tagged(4, community.body),
        tagged(
          0xa2,
          Buffer.concat([
            tagged(2, id.body),
            tagged(2, whole(BigInt(error))),
            tagged(2, whole(BigInt(index))),
            tagged(0x30, back),
          ]),
        ),
      ]),
    );
  };
  socket.on('message', (data, from) => {
    const said = answer(data);
    if (said) {
      socket.send(said, from.port, from.address);
    }
  });
  await new Promise<void>(ready => {
    socket.bind(port, '127.0.0.1', ready);
  });
  return {
    port: socket.address().port,
    values,
    sets: () => sets,
    close: () => {
      socket.close();
    },
  };
}
const SYSTEM = '1.3.6.1.2.1.1';
const IF = '1.3.6.1.2.1.2.2.1';
const IFX = '1.3.6.1.2.1.31.1.1.1';
/** The values of a small switch: who it is, and some interfaces of which the last is down. */
export function switchOf(ports: number): Record<string, DeviceValue> {
  const values: Record<string, DeviceValue> = {
    [`${SYSTEM}.1.0`]: { tag: 'text', value: 'A small switch for the tests' },
    [`${SYSTEM}.2.0`]: { tag: 'oid', value: '1.3.6.1.4.1.99999.1' },
    [`${SYSTEM}.3.0`]: { tag: 'ticks', value: '36061200' },
    [`${SYSTEM}.4.0`]: { tag: 'text', value: 'network@example.com', writes: true },
    [`${SYSTEM}.5.0`]: { tag: 'text', value: 'switch-1', writes: true },
    [`${SYSTEM}.6.0`]: { tag: 'text', value: '', writes: true },
  };
  for (let at = 1; at <= ports; at++) {
    const isDown = at === ports;
    Object.assign(values, {
      [`${IF}.1.${at}`]: { tag: 'integer', value: String(at) },
      [`${IF}.2.${at}`]: { tag: 'text', value: `GigabitEthernet0/${at}` },
      [`${IF}.3.${at}`]: { tag: 'integer', value: '6' },
      [`${IF}.4.${at}`]: { tag: 'integer', value: '1500' },
      [`${IF}.5.${at}`]: { tag: 'gauge', value: '1000000000' },
      [`${IF}.6.${at}`]: { tag: 'hex', value: `02:00:5e:00:53:${at.toString(16).padStart(2, '0')}` },
      [`${IF}.7.${at}`]: { tag: 'integer', value: '1', writes: true },
      [`${IF}.8.${at}`]: { tag: 'integer', value: isDown ? '2' : '1' },
      [`${IF}.10.${at}`]: { tag: 'counter', value: String(at * 1_000_000) },
      [`${IF}.14.${at}`]: { tag: 'counter', value: '0' },
      [`${IF}.16.${at}`]: { tag: 'counter', value: String(at * 2_000_000) },
      [`${IF}.20.${at}`]: { tag: 'counter', value: '0' },
      [`${IFX}.1.${at}`]: { tag: 'text', value: `Gi0/${at}` },
      [`${IFX}.6.${at}`]: { tag: 'counter64', value: String(at * 1_000_000) },
      [`${IFX}.10.${at}`]: { tag: 'counter64', value: String(at * 2_000_000) },
      [`${IFX}.15.${at}`]: { tag: 'gauge', value: '1000' },
      [`${IFX}.18.${at}`]: { tag: 'text', value: at === 1 ? 'Uplink' : '', writes: true },
    } satisfies Record<string, DeviceValue>);
  }
  return values;
}
