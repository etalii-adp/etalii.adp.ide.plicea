/* The calls that read a device, walk its objects and compare two readings. */
import type { AgentParameters } from '../../../../../../core/platform/service/agent';
import { type Value, fits, isSame } from '../../format/values';
import type { ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { type Device, type Held, type SnmpDocument, addressOf, emptyDocument } from '../../document';
import type { Session } from '../protocol/session';
import type { Reading, State } from './reading';
import { deviceIn, documentOf, spoken } from './devices';
import { type Names, comparedSaid, namesIn, readingSaid } from './words';
import type { ToolCall, ToolCallAgent } from '../../../../../../core/platform/service/tool-call';
import { calledAs, mibOf, numbered } from '../../format/mib';
import { SECRETS, type Secret, changesOf, secretKey, secretsOf, setSecret } from './kept';
import { type Change, type Compared, leftOf } from '../../format/changes';

const MOST_VALUES = 5000;
const USUAL_VALUES = 1000;
const WALK_MS = 40_000;

export const args = (properties: AgentParameters['properties'], required: readonly string[] = []): AgentParameters => ({
  type: 'object',
  properties,
  required,
});
export const DEVICE = {
  type: 'string',
  minLength: 1,
  maxLength: 200,
  description: 'The device: its id, or its name where no other device has that name. Leave it out where there is one.',
} as const;
export const CHANGE = { type: 'string', minLength: 1, maxLength: 60, description: 'The change, by its id.' } as const;
export const worded = (error: unknown): string => (error instanceof Error ? error.message : String(error));
export const NONE: Value = { type: 'none', value: '' };
export const valueOf = ({ type, value }: Value): Value => ({ type, value });

const readings = async (
  host: ToolServiceHost,
  device: Device,
  run: (session: Session) => Promise<{ values: readonly Held[]; cut?: boolean }>,
): Promise<Reading> => {
  const started = performance.now();
  const { values, cut } = await spoken(host, device, run);
  return {
    device: device.id,
    when: new Date().toISOString(),
    took: Math.round(performance.now() - started),
    values,
    ...(cut ? { cut } : {}),
  };
};

/* what a call answers in words, by the names of the document it was made for */
export const worder = <A, R>(
  words: (answer: R, names: Names) => string,
): Pick<ToolCallAgent<A, R>, 'said' | 'saidWith'> => ({
  said: answer => words(answer, namesIn(emptyDocument())),
  saidWith: async (answer, _, host) => words(answer, namesIn(await documentOf(host))),
});

export const read: ToolCall<{ device?: string; objects: string[] }, Reading> = {
  title: 'Read objects of a device',
  looked: true,
  arguments: args(
    {
      device: DEVICE,
      objects: {
        type: 'array',
        minItems: 1,
        maxItems: 200,
        items: { type: 'string', minLength: 1, maxLength: 700 },
        description: 'The objects, each by its name with its row, as sysName.0 or ifAlias.3, or by its number.',
      },
    },
    ['objects'],
  ),
  async run({ device, objects }, host) {
    const doc = await documentOf(host);
    const mib = mibOf(doc);
    const oids = [...new Set(objects.map(one => numbered(mib, one)))];
    return readings(host, deviceIn(doc, device), async session => ({ values: await session.get(oids) }));
  },
  agent: {
    openWorld: true,
    description:
      'Asks a device for the values objects have now, and answers them with their names. It changes nothing on the device.',
    meta: {
      title: 'Read objects of a device',
      effect: { does: 'reads' },
      when: 'Use it for objects you know the names of; use walk to see what there is.',
      examples: [{ device: 'Core switch', objects: ['sysName', 'ifOperStatus.1'] }],
    },
    ...worder(readingSaid),
  },
};
export const walk: ToolCall<{ device?: string; from: string; most?: number }, Reading> = {
  title: 'Read all there is under an object',
  looked: true,
  arguments: args(
    {
      device: DEVICE,
      from: {
        type: 'string',
        minLength: 1,
        maxLength: 700,
        description: 'The object, by its name, as system, ifTable or hrStorageTable, or by its number.',
      },
      most: {
        type: 'integer',
        minimum: 1,
        maximum: MOST_VALUES,
        description: `The most values that are read; ${USUAL_VALUES} where it is left out.`,
      },
    },
    ['from'],
  ),
  async run({ device, from, most }, host) {
    const doc = await documentOf(host);
    const root = numbered(mibOf(doc), from, false);
    return readings(host, deviceIn(doc, device), session =>
      session.walk(root, most ?? USUAL_VALUES, Date.now() + WALK_MS),
    );
  },
  agent: {
    openWorld: true,
    description:
      'Reads everything a device has under an object: a group, or a table, which is answered as its rows. It changes nothing on the device.',
    meta: {
      title: 'Read a group or a table',
      effect: { does: 'reads' },
      when: 'Use it to find out what a device has: system says who it is, ifTable and ifXTable are its interfaces.',
      examples: [{ device: 'Core switch', from: 'ifTable' }],
    },
    ...worder(readingSaid),
  },
};
export const state: ToolCall<Record<string, never>, State> = {
  title: 'Read whether devices can be reached',
  looked: true,
  arguments: args({}),
  run: async (_, host) => ({ reaches: !host.offered.online, secrets: Object.keys(await secretsOf(host)) }),
};
export const setSecretCall: ToolCall<{ device: string; secret: Secret; value: string }, string[]> = {
  title: 'Set a community or a password',
  arguments: args(
    {
      device: { type: 'string', minLength: 1, maxLength: 60, description: 'The device, by its id.' },
      secret: { type: 'string', enum: SECRETS, description: 'Which one.' },
      value: { type: 'string', maxLength: 1000, description: 'Its value; empty forgets it.' },
    },
    ['device', 'secret', 'value'],
  ),
  async run({ device, secret, value }, host) {
    /* one is forgotten too where its device is gone from the document */
    const address = value ? addressOf(deviceIn(await documentOf(host), device)) : '';
    return setSecret(host, secretKey(device, secret), { value, address });
  },
};

/* how the settings of one device stand, and what is left on it */
export async function comparedOf(
  host: ToolServiceHost,
  doc: SnmpDocument,
  device: Device,
  changes: readonly Change[],
): Promise<Compared[]> {
  const mib = mibOf(doc);
  const settings = (doc.settings ?? []).filter(one => one.device === device.id);
  const left = leftOf(changes, doc.settings ?? []).filter(one => one.device === device.id);
  if (!settings.length && !left.length) {
    return [];
  }
  let now = new Map<string, Value>();
  let why: string | undefined;
  try {
    const oids = [...new Set([...settings, ...left].map(one => one.oid))];
    now = new Map((await spoken(host, device, session => session.get(oids))).map(one => [one.oid, valueOf(one)]));
  } catch (error) {
    why = worded(error);
  }
  return [
    ...settings.map((one): Compared => {
      const wanted: Value = { type: one.type, value: one.value };
      const has = now.get(one.oid);
      return {
        setting: one.id,
        device: device.id,
        oid: one.oid,
        called: calledAs(mib, one.oid),
        type: one.type,
        wanted,
        ...(has ? { now: has } : {}),
        ...(why === undefined
          ? { standing: fits(wanted, has, mib.of(one.oid)) ? 'same' : 'differs' }
          : { standing: 'unknown', why }),
      };
    }),
    ...left.flatMap((one): Compared[] => {
      const has = now.get(one.oid);
      const row = {
        device: device.id,
        oid: one.oid,
        called: calledAs(mib, one.oid),
        type: one.type,
        wanted: one.before,
        ...(has ? { now: has } : {}),
      };
      if (why !== undefined) {
        return [{ ...row, standing: 'unknown', why }];
      }
      /* somebody else changed it since, so that it is no longer what a setting of the document left */
      return has && isSame(has, one.after) ? [{ ...row, standing: 'left' }] : [];
    }),
  ];
}
export const devicesFor = (doc: SnmpDocument, named: string | undefined): readonly Device[] =>
  named ? [deviceIn(doc, named)] : doc.devices;
export const compare: ToolCall<{ device?: string }, Compared[]> = {
  title: 'Compare the settings with the devices',
  looked: true,
  arguments: args({
    device: { ...DEVICE, description: 'The device, by its id or name; all of them where it is left out.' },
  }),
  async run({ device }, host) {
    const doc = await documentOf(host);
    const changes = await changesOf(host);
    return (await Promise.all(devicesFor(doc, device).map(one => comparedOf(host, doc, one, changes)))).flat();
  },
  agent: {
    openWorld: true,
    description:
      'Compares the settings the document wants with what the devices have now, and says which differ. It changes nothing on a device: apply does.',
    meta: { title: 'Compare settings with devices', effect: { does: 'reads' }, when: 'Use it before apply.' },
    ...worder(comparedSaid),
  },
};
