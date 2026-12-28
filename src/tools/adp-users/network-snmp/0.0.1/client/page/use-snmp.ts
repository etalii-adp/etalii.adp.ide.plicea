/* What an open document of SNMP devices shows and does, kept while it is open. */
import {
  type Dialogs,
  LEAST,
  type Look,
  MOST,
  ROOM,
  SYSTEM,
  type SnmpPage,
  type SnmpShown,
  TABS,
  USUAL_EVERY,
  plain,
} from '../page';
import { type Device, type Held, type SnmpDocument, emptyDocument } from '../../document';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { calledAs, mibOf, numbered, typeFor } from '../../format/mib';
import { useLive, worded } from '../live';
import { type Values, portsOf } from '../../format/ports';
import { type Value, isSame, said, valueFrom } from '../../format/values';
import type { Applied, Compared } from '../../format/changes';
import { newShortGuid } from '../../../../../../core/platform/ids';
import {
  addDevice,
  addWatch,
  importMib,
  modulesOf,
  moveDevice,
  record,
  removeDevice,
  removeModule,
  removeSetting,
  removeWatch,
  setDevice,
  setSetting,
  setWatch,
} from '../../format/edits';
import { type MenuEntry, clamp, follow } from '../../../../../../core/client/portal/tool/kit';
import { stated } from '../../../../../../core/platform/fields';
import { nth } from '../../../../../../core/platform/present';

/** Works out what the page draws of a document of SNMP Devices. */
export function useSnmp(shown: SnmpShown, dialogs: Dialogs): SnmpPage {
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

  const page: SnmpPage = {
    shown,
    doc,
    mib,
    locked,
    canApply: live.reaches === true && !host.service.forGuest,
    live,
    dialogs,
    find,
    setFind,
    devices: doc.devices.filter(one =>
      `${one.name} ${one.host ?? ''} ${one.description ?? ''}`.toLowerCase().includes(find.trim().toLowerCase()),
    ),
    device,
    pick: id => {
      kept({ device: id, port: undefined });
    },
    add: () => {
      const id = newShortGuid();
      change(now => {
        addDevice(now, `Device ${now.devices.length + 1}`).id = id;
      });
      kept({ device: id, tab: 'Connection' });
    },
    menu: (event, id) => {
      event.preventDefault();
      const at = doc.devices.findIndex(one => one.id === id);
      const one = nth(doc.devices, at);
      const entries: MenuEntry[] = [
        {
          label: one.writes ? 'Forbid Changes' : 'Allow Changes',
          icon: one.writes ? 'lock' : 'edit',
          disabled: locked,
          action: () => {
            if (one.writes) {
              changeDevice(id, each => {
                setDevice(each, { writes: false });
              });
            } else {
              page.dialogs.allow(page, one, () => {
                changeDevice(id, each => {
                  setDevice(each, { writes: true });
                });
              });
            }
          },
        },
        '-',
        {
          label: 'Move Up',
          icon: 'up',
          disabled: locked || at === 0,
          action: () => {
            change(now => {
              moveDevice(now, id, at - 1);
            });
          },
        },
        {
          label: 'Move Down',
          icon: 'down',
          disabled: locked || at === doc.devices.length - 1,
          action: () => {
            change(now => {
              moveDevice(now, id, at + 1);
            });
          },
        },
        '-',
        {
          label: 'Delete',
          icon: 'trash',
          disabled: locked,
          action: () => {
            change(now => {
              removeDevice(now, id);
            });
          },
        },
      ];
      host.shell.menu(entries, event.clientX, event.clientY);
    },
    setDevice: asked => {
      if (device) {
        changeDevice(device.id, one => {
          setDevice(one, asked);
        });
      }
    },
    setSecret: (secret, value) => {
      if (device) {
        /* it is kept for the address the document has, so that is written first */
        writing.current
          .then(() => host.service.call<string[]>(item, 'set_secret', { device: device.id, secret, value }))
          .then(live.setSecrets, failed);
      }
    },
    hasSecret: secret => !!device && live.secrets.includes(`${device.id}.${secret}`),
    tab,
    chooseTab: chosen => {
      kept({ tab: chosen });
    },
    every,
    setEvery: seconds => {
      kept({ every: seconds });
    },
    values,
    keptAt: isKept ? recorded.when : undefined,
    keepValues: () => {
      if (device && live.known.when) {
        const { when } = live.known;
        change(now => {
          record(now, device.id, when, [...live.known.values.values()]);
        });
      }
    },
    ports,
    port: ports.find(one => one.index === look.port),
    pickPort: index => {
      kept({ port: index === look.port ? undefined : index });
    },
    watches: (doc.watches ?? []).filter(one => one.device === device?.id),
    watch: oid => {
      if (device) {
        change(now => {
          addWatch(now, device.id, oid, stated({ now: values.get(oid)?.type }));
        });
      }
    },
    setWatch: (id, asked) => {
      change(now => {
        const found = now.watches?.find(one => one.id === id);
        if (found) {
          setWatch(found, asked);
        }
      });
    },
    watchMenu: (event, watch) => {
      event.preventDefault();
      host.shell.menu(
        [
          {
            label: 'Change How It Shows',
            icon: 'edit',
            disabled: locked,
            action: () => {
              dialogs.watch(page, watch);
            },
          },
          {
            label: 'Show Among the Objects',
            icon: 'search',
            action: () => {
              kept({ tab: 'Browse', object: mib.of(watch.oid)?.oid ?? watch.oid });
            },
          },
          '-',
          {
            label: 'Stop Watching',
            icon: 'trash',
            disabled: locked,
            action: () => {
              change(now => {
                removeWatch(now, watch.id);
              });
            },
          },
        ],
        event.clientX,
        event.clientY,
      );
    },
    settings,
    compared: mine,
    waiting,
    settingOf: oid => settings.find(one => one.oid === oid),
    set: (object, typed, more = {}) => {
      if (!device) {
        return 'No device is chosen.';
      }
      try {
        const oid = numbered(mib, object);
        const now = values.get(oid);
        /* tried on a copy, so that a value that cannot be is said where it is typed */
        setSetting({ snmp: 1, devices: [], objects: doc.objects }, device.id, oid, typed, { ...more, now: now?.type });
        const type = more.type ?? typeFor(mib.of(oid), now?.type, typed);
        const isNow = !!now && isSame(now, { type, value: valueFrom(type, typed, mib.of(oid)) });
        if (isNow && !page.settingOf(oid) && !more.note) {
          return undefined;
        }
        change(each => {
          setSetting(each, device.id, oid, typed, { ...more, now: now?.type });
        });
        return undefined;
      } catch (error) {
        return worded(error);
      }
    },
    unset: id => {
      change(now => {
        removeSetting(now, id);
      });
    },
    letGo: row => {
      host.service.call(item, 'let_go', { device: row.device, oid: row.oid }).catch(failed);
    },
    apply: () => {
      if (!device || !waiting.length) {
        return;
      }
      const ask = (): void => {
        dialogs.apply(page, waiting, () => void doApply(waiting));
      };
      if (device.writes) {
        ask();
      } else {
        dialogs.allow(page, device, () => {
          changeDevice(device.id, one => {
            setDevice(one, { writes: true });
          });
          ask();
        });
      }
    },
    applying,
    changes: live.changes.filter(one => one.device === device?.id),
    turn: one => {
      setTurning(one.id);
      host.service
        .call(item, one.state === 'made' ? 'take_back' : 'make_again', { change: one.id })
        .catch(failed)
        .finally(() => {
          setTurning(undefined);
          void live.compare();
        });
    },
    turning,
    object: look.object ?? SYSTEM,
    pickObject: oid => {
      kept({ object: oid });
    },
    importMib: text => {
      const read = importMib({ ...doc }, text);
      change(now => {
        importMib(now, text);
      });
      const missing = read.missing.map(one => `${one.name}${one.module ? ` of ${one.module}` : ''}`);
      if (missing.length) {
        failed(
          `${read.module} starts at ${missing.join(', ')}, which is not known. Import the MIB file it is in first, and then this one again.`,
        );
      }
      return `${read.module}: ${read.objects.length} objects, ${read.taken} of them new.`;
    },
    modules: modulesOf(doc),
    removeModule: module => {
      change(now => {
        removeModule(now, module);
      });
    },
    failed,
    saidOf,
    called: oid => calledAs(mib, oid),
    objectNamed: name => {
      try {
        const oid = numbered(mib, name);
        return { oid, object: mib.of(oid) };
      } catch (error) {
        return { wrong: worded(error) };
      }
    },
    settable: [...values.keys()].filter(oid => mib.of(oid)?.access === 'write').map(oid => calledAs(mib, oid)),
    sized: room.list ? { '--snmp-list': `${room.list}px` } : {},
    resizeList: event => {
      const bar = event.currentTarget as HTMLElement;
      const list = bar.previousElementSibling as HTMLElement;
      const from = list.offsetWidth;
      let size = from;
      follow(event, bar, {
        move: dx => {
          size = clamp(from + dx, LEAST, MOST);
          bar.parentElement?.style.setProperty('--snmp-list', `${size}px`);
        },
        up: () => {
          host.shell.look(ROOM, { list: size });
          host.shell.redraw({ view: true });
        },
      });
    },
  };
  return page;
}
