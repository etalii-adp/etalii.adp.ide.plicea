/* What the page of SNMP devices asks its service, and the agent too: to read objects of a device and all there is under
   one, to compare the settings the document wants with what the devices say, to make the devices so, and to take a change
   back on the device or make it again. A device is changed only where a person allowed it for that device (writes), and
   after every change it is read again, since some devices say yes and keep what they had. */
import type { Device, MibObject, SettableForm } from '../../document';
import { ROW_STATUS, type Value, fits, isSame, said, setTypeOf } from '../../format/values';
import type { Session } from '../protocol/session';
import { type Mib, calledAs, mibOf, numbered } from '../../format/mib';
import type { Applied, Change, Compared } from '../../format/changes';
import {
  CHANGE,
  DEVICE,
  NONE,
  args,
  compare,
  comparedOf,
  devicesFor,
  read,
  setSecretCall,
  state,
  valueOf,
  walk,
  worded,
  worder,
} from './reading-calls';
import { newShortGuid } from '../../../../../../core/platform/ids';
import { after, parentOf } from '../../format/oid';
import type { ToolCall, ToolCalls } from '../../../../../../core/platform/service/tool-call';
import { changesOf, inTurn, keepChanges } from './kept';
import { deviceIn, documentOf, spoken } from './devices';
import { appliedSaid, changesSaid } from './words';
import type { ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { nth } from '../../../../../../core/platform/present';
import { ignored } from '../../../../../../core/log';

const mayChange = (device: Device): void => {
  if (!device.writes) {
    throw new Error(
      `"${device.name}" may not be changed from here. A person allows it with Allow Changes, under Connection of the device.`,
    );
  }
};
interface Step {
  readonly oid: string;
  readonly type: SettableForm;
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
  const now = await session.get(oids).catch(ignored('network-snmp/calls'));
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
  const change = nth(changes, at);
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
      return nth((await made(session, mib, device, [step])).applied, 0);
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
