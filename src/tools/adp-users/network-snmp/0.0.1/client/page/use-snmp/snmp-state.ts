/* What the page of an SNMP device keeps: the device that is looked at, its values, and what is written to it. */
import { type Look, ROOM, type SnmpShown, TABS, USUAL_EVERY, plain } from '../../page';
import {
  type Device,
  type Held,
  type Recorded,
  type Setting,
  type SnmpDocument,
  emptyDocument,
} from '../../../document';
import { type Dispatch, type StateUpdater, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { type Mib, mibOf } from '../../../format/mib';
import { type Live, useLive, worded } from '../../live';
import { type Port, type Values, portsOf } from '../../../format/ports';
import { type Value, said } from '../../../format/values';
import type { Applied, Compared } from '../../../format/changes';
import type { Item, ToolHost } from '../../../../../../../core/client/portal/tool/kit';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface SnmpState {
  readonly doc: SnmpDocument;
  readonly mib: Mib;
  readonly locked: boolean;
  readonly live: Live;
  readonly host: ToolHost;
  readonly find: string;
  readonly setFind: Dispatch<StateUpdater<string>>;
  readonly device: Device | undefined;
  readonly kept: (more: Look) => void;
  readonly change: (by: (doc: SnmpDocument) => void) => void;
  readonly changeDevice: (id: string, by: (device: Device) => void) => void;
  readonly writing: RefObject<Promise<unknown>>;
  readonly item: Item;
  readonly failed: (error: unknown) => void;
  readonly tab: 'Overview' | 'Interfaces' | 'Browse' | 'Configuration' | 'History' | 'Connection';
  readonly every: number;
  readonly values: Values;
  readonly isKept: boolean;
  readonly recorded: Recorded | undefined;
  readonly ports: Port[];
  readonly look: Look;
  readonly settings: Setting[];
  readonly mine: Compared[];
  readonly waiting: Compared[];
  readonly doApply: (rows: readonly Compared[]) => Promise<void>;
  readonly applying: boolean;
  readonly setTurning: Dispatch<StateUpdater<string | undefined>>;
  readonly turning: string | undefined;
  readonly saidOf: (oid: string, value: Value | undefined) => string;
  readonly room: { list?: number };
}

/** What the page of an SNMP device keeps: the device that is looked at, its values, and what is written to it. */
export function useSnmpState(shown: SnmpShown): SnmpState {
  const { host, item, locked } = shown;
  const doc = plain<SnmpDocument>(shown.doc ?? emptyDocument());
  const [find, setFind] = useState('');
  const [applying, setApplying] = useState(false);
  const [turning, setTurning] = useState<string | undefined>();
  const name = `snmp:${item.id}`;
  const look = (host.shell.looked(name) as Look | undefined) ?? {};
  const room = (host.shell.looked(ROOM) as { list?: number } | undefined) ?? {};
  const kept = (more: Look): void => {
    host.shell.look(name, { ...(host.shell.looked(name) ?? {}), ...more });
    host.shell.redraw({ view: true });
  };
  const device = doc.devices.find(one => one.id === look.device) ?? doc.devices[0];
  const tab = look.tab && TABS.includes(look.tab) ? look.tab : 'Overview';
  const every = look.every ?? USUAL_EVERY;
  const mib = useMemo(() => mibOf(doc), [doc.objects]);
  const live = useLive(host, item, doc, device, { withPorts: tab === 'Overview' || tab === 'Interfaces', every });
  const recorded = device && doc.recorded?.find(one => one.device === device.id);
  const isKept = !live.known.values.size && !!recorded;
  const values: Values = isKept
    ? new Map(recorded.values.map((one): [string, Held] => [one.oid, one]))
    : live.known.values;
  const ports = portsOf(values);
  const failed = (error: unknown): void => {
    host.problems.failed(item, worded(error));
  };
  /* what is applied is read from the document, so what is being written is waited for */
  const writing = useRef<Promise<unknown>>(Promise.resolve());
  const change = (by: (doc: SnmpDocument) => void): void => {
    if (!locked) {
      writing.current = shown.change(by).catch(failed);
    }
  };
  const changeDevice = (id: string, by: (device: Device) => void): void => {
    change(now => {
      const found = now.devices.find(one => one.id === id);
      if (found) {
        by(found);
      }
    });
  };
  const mine = live.compared.filter(one => one.device === device?.id);
  const waiting = mine.filter(one => one.standing === 'differs' || one.standing === 'left');
  const settings = (doc.settings ?? []).filter(one => one.device === device?.id);
  const saidOf = (oid: string, value: Value | undefined): string => (value ? said(value, mib.of(oid)) : '');
  /* what is wrong with the devices, until it is otherwise: each problem leads to where it is put right */
  const problems = [
    ...(device && live.known.error
      ? [
          {
            severity: 'error' as const,
            device: device.id,
            tab: 'Connection' as const,
            message: `"${device.name}": ${live.known.error}`,
          },
        ]
      : []),
    ...live.compared.flatMap(one => {
      const called = `${one.called} of "${doc.devices.find(each => each.id === one.device)?.name ?? one.device}"`;
      return one.standing === 'differs' || one.standing === 'left'
        ? [
            {
              severity: 'warning' as const,
              device: one.device,
              tab: 'Configuration' as const,
              message:
                one.standing === 'left'
                  ? `${called} is still ${saidOf(one.oid, one.now)}, as a setting made it that is no longer here. Apply puts back ${saidOf(one.oid, one.wanted)}.`
                  : `${called} is ${one.now ? saidOf(one.oid, one.now) : 'not there'} and should be ${saidOf(one.oid, one.wanted)}. Apply makes it so.`,
            },
          ]
        : [];
    }),
  ];
  const problemsSaid = JSON.stringify(problems);
  useEffect(() => {
    host.problems.report(
      item,
      problems.map(one => ({
        severity: one.severity,
        message: one.message,
        select: () => {
          host.shell.openDoc(item, 'designer');
          kept({ device: one.device, tab: one.tab });
        },
      })),
    );
  }, [item.id, problemsSaid]);
  const doApply = async (rows: readonly Compared[]): Promise<void> => {
    if (!device) {
      return;
    }
    setApplying(true);
    try {
      await writing.current;
      const applied = await host.service.call<Applied[]>(item, 'apply', {
        device: device.id,
        objects: rows.map(one => one.oid),
      });
      for (const one of applied.filter(each => !each.ok)) {
        failed(`${one.called} of "${device.name}" was not changed: ${one.why ?? 'it is not known why'}.`);
      }
    } catch (error) {
      failed(error);
    }
    setApplying(false);
    await live.compare();
  };
  return {
    doc,
    mib,
    locked,
    live,
    host,
    find,
    setFind,
    device,
    kept,
    change,
    changeDevice,
    writing,
    item,
    failed,
    tab,
    every,
    values,
    isKept,
    recorded,
    ports,
    look,
    settings,
    mine,
    waiting,
    doApply,
    applying,
    setTurning,
    turning,
    saidOf,
    room,
  };
}
