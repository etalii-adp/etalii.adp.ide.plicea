/* What the page of SNMP Devices asks its service, and the agent too: to read objects of a device and all there is under
   one, to compare the settings the document wants with what the devices say, to make the devices so, and to take a change
   back on the device or make it again. A device is changed only where a person allowed it for that device (writes), and
   after every change it is read again, since some devices say yes and keep what they had. */
import type { AgentParameters } from '../../../../../../core/platform/service/agent';
import type {
  ToolCall,
  ToolCallAgent,
  ToolCalls,
  ToolServiceHost,
} from '../../../../../../core/platform/service/tool-service';
import { newShortGuid } from '../../../../../../core/platform/ids';
import { emptyDocument, type Device, type Held, type MibObject, type SetType, type SnmpDocument } from '../../document';
import { leftOf, type Applied, type Change, type Compared } from '../../model/changes';
import { calledAs, mibOf, numbered, type Mib } from '../../model/mib';
import { after, parentOf } from '../../model/oid';
import { fits, isSame, ROW_STATUS, said, setTypeOf, type Value } from '../../model/values';
import type { Session } from '../protocol/session';
import { deviceIn, documentOf, spoken } from './devices';
import { appliedSaid, changesSaid, comparedSaid, namesIn, readingSaid, type Names } from './words';
import { changesOf, inTurn, keepChanges, secretKey, SECRETS, secretsOf, setSecret, type Secret } from './kept';

/** What a device answered: when, in how many milliseconds, and its values. */
export interface Reading {
  readonly device: string;
  readonly when: string;
  readonly took: number;
  readonly values: readonly Held[];
  /** whether there is more than was read */
  readonly cut?: boolean;
}
export interface State {
  /** whether this Plicea can reach a device at all */
  readonly reaches: boolean;
  /** the secrets this person set, by device and name */
  readonly secrets: readonly string[];
}
const MOST_VALUES = 5000;
const USUAL_VALUES = 1000;
const WALK_MS = 40_000;

const args = (properties: AgentParameters['properties'], required: readonly string[] = []): AgentParameters => ({
  type: 'object',
  properties,
  required,
});
const DEVICE = {
  type: 'string',
  minLength: 1,
  maxLength: 200,
  description: 'The device: its id, or its name where no other device has that name. Leave it out where there is one.',
} as const;
const CHANGE = { type: 'string', minLength: 1, maxLength: 60, description: 'The change, by its id.' } as const;
const worded = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const NONE: Value = { type: 'none', value: '' };
const valueOf = ({ type, value }: Value): Value => ({ type, value });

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
const worder = <A, R>(words: (answer: R, names: Names) => string): Pick<ToolCallAgent<A, R>, 'said' | 'saidWith'> => ({
  said: answer => words(answer, namesIn(emptyDocument())),
  saidWith: async (answer, _, host) => words(answer, namesIn(await documentOf(host))),
});

const read: ToolCall<{ device?: string; objects: string[] }, Reading> = {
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
const walk: ToolCall<{ device?: string; from: string; most?: number }, Reading> = {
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
const state: ToolCall<Record<string, never>, State> = {
  title: 'Read whether devices can be reached',
  looked: true,
  arguments: args({}),
  run: async (_, host) => ({ reaches: !host.offered.online, secrets: Object.keys(await secretsOf(host)) }),
};
const setSecretCall: ToolCall<{ device: string; secret: Secret; value: string }, string[]> = {
  title: 'Set a community or a password',
  arguments: args(
    {
      device: { type: 'string', minLength: 1, maxLength: 60, description: 'The device, by its id.' },
      secret: { type: 'string', enum: SECRETS, description: 'Which one.' },
      value: { type: 'string', maxLength: 1000, description: 'Its value; empty forgets it.' },
    },
    ['device', 'secret', 'value'],
  ),
  run: ({ device, secret, value }, host) => setSecret(host, secretKey(device, secret), value),
};

/* how the settings of one device stand, and what is left on it */
async function comparedOf(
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
const devicesFor = (doc: SnmpDocument, named: string | undefined): readonly Device[] =>
  named ? [deviceIn(doc, named)] : doc.devices;
const compare: ToolCall<{ device?: string }, Compared[]> = {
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

const mayChange = (device: Device): void => {
  if (!device.writes) {
    throw new Error(
      `"${device.name}" may not be changed from here. A person allows it with Allow Changes, under Connection of the device.`,
    );
  }
};
interface Step {
  readonly oid: string;
  readonly type: SetType;
  readonly value: string;
}
/* what undoes a change: the value from before, or, of a row that was made, that it goes away again */
function stepTo(value: Value, oid: string, object: MibObject | undefined): Step {
  const type = setTypeOf(value.type);
  if (type) {
    return { oid, type, value: value.value };
  }
  if (value.type === 'none' && object?.values === ROW_STATUS) {
    return { oid, type: 'integer', value: '6' };
  }
  throw new Error(
    value.type === 'none'
      ? 'It was not there before, and SNMP has no way to take it away'
      : `Its value from before is a ${value.type}, which cannot be set`,
  );
}
/* sets some objects at once, reads them again, and says what came of each */
async function made(
  session: Session,
  mib: Mib,
  device: Device,
  steps: readonly Step[],
): Promise<{ applied: Applied[]; changes: Change[] }> {
  const oids = steps.map(one => one.oid);
  const before = await session.get(oids);
  let why: string | undefined;
  try {
    await session.set(steps);
  } catch (error) {
    why = worded(error);
  }
  /* read again even where it failed: a device that did not answer may have done it all the same */
  const now = await session.get(oids).catch(() => undefined);
  const applied: Applied[] = [];
  const changes: Change[] = [];
  steps.forEach((step, at) => {
    const was = valueOf(before[at] ?? NONE);
    const is = now?.[at] ? valueOf(now[at]) : undefined;
    const ok = !!is && fits(step, is, mib.of(step.oid));
    applied.push({
      device: device.id,
      oid: step.oid,
      called: calledAs(mib, step.oid),
      before: was,
      ...(is ? { after: is } : {}),
      ok,
      ...(ok ? {} : { why: why ?? 'the device said yes and kept what it had' }),
    });
    if (is && !isSame(was, is)) {
      changes.push({
        id: newShortGuid(),
        device: device.id,
        oid: step.oid,
        type: step.type,
        before: was,
        after: is,
        when: new Date().toISOString(),
        state: 'made',
      });
    }
  });
  return { applied, changes };
}
/* the settings of one row of a table that is made or taken away go to the device at once, as its tables ask; every
   other one goes by itself, so that one a device refuses keeps none of the others from it */
function together(mib: Mib, rows: readonly Compared[]): Compared[][] {
  const rowOf = (oid: string): string | undefined => {
    const object = mib.of(oid);
    return object && mib.at(parentOf(object.oid))?.is === 'row'
      ? `${parentOf(object.oid)} ${after(oid, object.oid)}`
      : undefined;
  };
  const whole = new Set(rows.filter(one => mib.of(one.oid)?.values === ROW_STATUS).map(one => rowOf(one.oid)));
  const groups = new Map<string, Compared[]>();
  for (const one of rows) {
    const row = rowOf(one.oid);
    const key = row !== undefined && whole.has(row) ? row : one.oid;
    groups.set(key, [...(groups.get(key) ?? []), one]);
  }
  return [...groups.values()];
}
const apply: ToolCall<{ device?: string; objects?: string[] }, Applied[]> = {
  title: 'Apply the settings to the devices',
  arguments: args({
    device: {
      ...DEVICE,
      description: 'The device, by its id or name; every device that may be changed where it is left out.',
    },
    objects: {
      type: 'array',
      maxItems: 500,
      items: { type: 'string', minLength: 1, maxLength: 700 },
      description: 'Only these objects, by their names or numbers; everything that differs where it is left out.',
    },
  }),
  run: ({ device: named, objects }, host) =>
    inTurn(host, async () => {
      const doc = await documentOf(host);
      const mib = mibOf(doc);
      const only = objects && new Set(objects.map(one => numbered(mib, one)));
      if (named) {
        mayChange(deviceIn(doc, named));
      }
      const devices = devicesFor(doc, named).filter(one => one.writes);
      if (!devices.length) {
        throw new Error(
          'No device may be changed from here. A person allows it with Allow Changes, under Connection of a device.',
        );
      }
      const all: Applied[] = [];
      for (const device of devices) {
        const changes = await changesOf(host);
        const rows = (await comparedOf(host, doc, device, changes)).filter(
          one => one.standing !== 'same' && (!only || only.has(one.oid)),
        );
        const unknown = rows.find(one => one.standing === 'unknown');
        if (unknown) {
          throw new Error(unknown.why);
        }
        /* what is left of settings that are gone is put back first */
        rows.sort((a, b) => Number(b.standing === 'left') - Number(a.standing === 'left'));
        if (!rows.length) {
          continue;
        }
        await spoken(
          host,
          device,
          async session => {
            for (const group of together(mib, rows)) {
              let steps: Step[];
              try {
                steps = group.map(one =>
                  one.standing === 'left'
                    ? stepTo(one.wanted, one.oid, mib.of(one.oid))
                    : { oid: one.oid, type: one.type, value: one.wanted.value },
                );
              } catch (error) {
                all.push(
                  ...group.map(({ device: of, oid, called }) => ({
                    device: of,
                    oid,
                    called,
                    ok: false,
                    why: worded(error),
                  })),
                );
                continue;
              }
              const done = await made(session, mib, device, steps);
              all.push(...done.applied);
              if (done.changes.length) {
                /* what was made is kept at once, so that it can be taken back whatever happens after it */
                await keepChanges(host, [...(await changesOf(host)), ...done.changes]);
              }
            }
          },
          true,
        );
      }
      host.push('changed', { item: host.item });
      return all;
    }),
  agent: {
    openWorld: true,
    description:
      'Makes the devices what the settings of the document say: each object that differs is set, read again, and kept in the history with what it was before, so that it can be taken back. What is left of a setting that is no longer in the document is put back as it was. It changes a real device, and only one a person allowed changes on.',
    meta: {
      title: 'Apply settings to devices',
      effect: { does: 'changes' },
      when: 'Use it after compare, and only where the person asked for the device to be changed. Switching off the interface a device is reached by cuts it off.',
    },
    ...worder(appliedSaid),
  },
};

const journal: ToolCall<Record<string, never>, Change[]> = {
  title: 'Read what was changed on the devices',
  looked: true,
  arguments: args({}),
  run: async (_, host) => [...(await changesOf(host))].reverse(),
  agent: {
    description:
      'Lists what was changed on the devices from here, the last change first, each with its id, what it was before and whether it was taken back.',
    meta: { title: 'Read the changes made on devices', effect: { does: 'reads' } },
    ...worder(changesSaid),
  },
};
/* takes a change back on its device, or makes it again, where the device still has what the change left */
async function turned(host: ToolServiceHost, id: string, back: boolean): Promise<Applied> {
  const doc = await documentOf(host);
  const mib = mibOf(doc);
  const changes = await changesOf(host);
  const at = changes.findIndex(one => one.id === id);
  if (at < 0) {
    throw new Error('There is no such change.');
  }
  const change = changes[at];
  if ((change.state === 'made') !== back) {
    throw new Error(back ? 'This change was taken back already.' : 'This change is made already.');
  }
  const device = deviceIn(doc, change.device);
  mayChange(device);
  const from = back ? change.after : change.before;
  const to = back ? change.before : change.after;
  const object = mib.of(change.oid);
  const step = stepTo(to, change.oid, object);
  const applied = await spoken(
    host,
    device,
    async session => {
      const [now = NONE] = await session.get([change.oid]);
      if (!isSame(valueOf(now), from)) {
        throw new Error(
          `${calledAs(mib, change.oid)} is ${said(now, object)} by now, and not ${said(from, object)}: something else changed it since.`,
        );
      }
      return (await made(session, mib, device, [step])).applied[0];
    },
    true,
  );
  if (!applied.ok) {
    throw new Error(`${applied.called} was not changed: ${applied.why ?? ''}.`);
  }
  await keepChanges(
    host,
    changes.map((one, each) => (each === at ? { ...one, state: back ? 'undone' : 'made' } : one)),
  );
  host.push('changed', { item: host.item });
  return applied;
}
const takeBack: ToolCall<{ change: string }, Applied> = {
  title: 'Undo a change on the device',
  arguments: args({ change: CHANGE }, ['change']),
  run: ({ change }, host) => inTurn(host, () => turned(host, change, true)),
  agent: {
    openWorld: true,
    description:
      'Takes a change back on its device: the object gets the value it had before. Refused where something else changed it since. The settings of the document stay as they are, so take the setting out or change it too, or apply makes the change again.',
    meta: { title: 'Undo a change on the device', effect: { does: 'changes' }, when: 'Read the journal for the ids.' },
    ...worder<{ change: string }, Applied>((one, names) => appliedSaid([one], names)),
  },
};
const makeAgain: ToolCall<{ change: string }, Applied> = {
  title: 'Redo a change on the device',
  arguments: args({ change: CHANGE }, ['change']),
  run: ({ change }, host) => inTurn(host, () => turned(host, change, false)),
  agent: {
    openWorld: true,
    description:
      'Makes a change again that was taken back on its device. Refused where something else changed it since.',
    meta: { title: 'Redo a change on the device', effect: { does: 'changes' }, when: 'Read the journal for the ids.' },
    ...worder<{ change: string }, Applied>((one, names) => appliedSaid([one], names)),
  },
};
const letGo: ToolCall<{ device: string; oid: string }, null> = {
  title: 'Leave a value on the device',
  arguments: args(
    {
      device: { type: 'string', minLength: 1, maxLength: 60, description: 'The device, by its id.' },
      oid: { type: 'string', minLength: 1, maxLength: 700, description: 'The object, by its number.' },
    },
    ['device', 'oid'],
  ),
  run: ({ device, oid }, host) =>
    inTurn(host, async () => {
      const changes = await changesOf(host);
      await keepChanges(
        host,
        changes.map(one => (one.device === device && one.oid === oid ? { ...one, left: true } : one)),
      );
      host.push('changed', { item: host.item });
      return null;
    }),
};

export const calls: ToolCalls = {
  read,
  walk,
  state,
  compare,
  apply,
  journal,
  take_back: takeBack,
  make_again: makeAgain,
  let_go: letGo,
  set_secret: setSecretCall,
};
