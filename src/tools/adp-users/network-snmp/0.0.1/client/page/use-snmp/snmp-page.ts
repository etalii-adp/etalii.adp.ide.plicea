/* What the page of an SNMP device shows and what its buttons do. */
import { type Dialogs, LEAST, MOST, ROOM, SYSTEM, type SnmpPage, type SnmpShown } from '../../page';
import { newShortGuid } from '../../../../../../../core/platform/ids';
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
} from '../../../format/edits';
import { nth } from '../../../../../../../core/platform/present';
import { type MenuEntry, clamp, follow } from '../../../../../../../core/client/portal/tool/kit';
import { stated } from '../../../../../../../core/platform/fields';
import { calledAs, numbered, typeFor } from '../../../format/mib';
import { isSame, valueFrom } from '../../../format/values';
import { worded } from '../../live';
import type { SnmpState } from './snmp-state';

/** What the other parts of the page take from here. */
export interface SnmpPageParts {
  readonly page: SnmpPage;
}

/** What the page of an SNMP device shows and what its buttons do. */
export function makeSnmpPage(
  shown: SnmpShown,
  dialogs: Dialogs,
  {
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
  }: SnmpState,
): SnmpPageParts {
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
    keptAt: isKept ? recorded?.when : undefined,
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
  return { page };
}
