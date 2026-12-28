/* What the page knows of the devices of a document: what they answered last, how their values went over time, and how the
   settings of the document stand. The service asks the devices (service/calls); the page asks it again and again while a
   device shows, one reading after the other. Where no device can be asked, as in the online version, the values the
   document keeps are shown. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import type { Device, Held, SnmpDocument } from '../document';
import type { Change, Compared } from '../format/changes';
import { isUnder } from '../format/oid';
import { liveOids, PORT_TABLES, portsOf, type Sample } from '../format/ports';
import type { Reading, State } from '../service/calls/reading';

export const TYPE = 'adp/network-snmp';
const MOST_SAMPLES = 180;
/* readings of one value that lie closer together than this, in milliseconds, say little of how fast it rises */
const APART = 900;
/* the group that says who a device is: what it is, how long it has run, who looks after it, its name and place */
export const SYSTEM = [1, 2, 3, 4, 5, 6, 7].map(number => `1.3.6.1.2.1.1.${number}.0`);
const AT_ONCE = 200;
const MOST_PORT_VALUES = 5000;

/** What is known of one device. */
export interface Known {
  readonly values: Map<string, Held>;
  readonly samples: Map<string, Sample[]>;
  when?: string;
  took?: number;
  /** why it could not be asked the last time */
  error?: string | undefined;
  /** whether its interfaces were read whole */
  hasPorts?: boolean;
}
export const worded = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/* takes in what was read: the values as they are now, and each number as one more of its readings */
function take(known: Known, reading: Reading): void {
  const at = Date.parse(reading.when);
  for (const one of reading.values) {
    known.values.set(one.oid, one);
    if (one.type !== 'none' && one.type !== 'text' && one.type !== 'hex') {
      const list = known.samples.get(one.oid) ?? [];
      const last = list.at(-1);
      if (!last || at - last.at >= APART) {
        list.push({ at, value: { type: one.type, value: one.value } });
      }
      if (list.length > MOST_SAMPLES) {
        list.shift();
      }
      known.samples.set(one.oid, list);
    }
  }
  known.when = reading.when;
  known.took = reading.took;
}

export interface Live {
  /** whether a device can be asked at all; undefined until that is known */
  readonly reaches: boolean | undefined;
  readonly secrets: readonly string[];
  readonly known: Known;
  /** what is known of each device, for the lamps of the list */
  of: (device: string) => Known | undefined;
  readonly asking: boolean;
  refresh: () => void;
  /** reads all there is under a number of the device that shows */
  walk: (root: string) => Promise<Reading>;
  readonly compared: readonly Compared[];
  readonly changes: readonly Change[];
  compare: () => Promise<void>;
  setSecrets: (secrets: readonly string[]) => void;
}

/** Follows the device that shows. */
export function useLive(
  host: ToolHost,
  item: Item,
  doc: SnmpDocument,
  device: Device | undefined,
  /* whether its interfaces are looked at too, and how often it is asked, in seconds; 0 for once */
  { withPorts, every }: { readonly withPorts: boolean; readonly every: number },
): Live {
  const [state, setState] = useState<State | undefined>();
  const [, draw] = useState(0);
  const [asking, setAsking] = useState(false);
  const [compared, setCompared] = useState<readonly Compared[]>([]);
  const [changes, setChanges] = useState<readonly Change[]>([]);
  const known = useRef(new Map<string, Known>());
  const now = useRef({ doc, device, withPorts, isBusy: false, isGone: false });
  now.current.doc = doc;
  now.current.device = device;
  now.current.withPorts = withPorts;
  const knownOf = (id: string): Known => {
    const found = known.current.get(id) ?? { values: new Map<string, Held>(), samples: new Map<string, Sample[]>() };
    known.current.set(id, found);
    return found;
  };
  const redraw = (): void => {
    if (!now.current.isGone) {
      draw(count => count + 1);
    }
  };

  useEffect(() => {
    now.current.isGone = false;
    host.service.call<State>(item, 'state').then(setState, () => {
      /* a page without a service of its own reaches nothing, and shows what the document keeps */
      setState({ reaches: false, secrets: [] });
    });
    return () => {
      now.current.isGone = true;
    };
  }, [item.id]);
  const reaches = state?.reaches;

  const readAll = async (of: Device, objects: readonly string[]): Promise<void> => {
    for (let at = 0; at < objects.length; at += AT_ONCE) {
      take(
        knownOf(of.id),
        await host.service.call<Reading>(item, 'read', { device: of.id, objects: objects.slice(at, at + AT_ONCE) }),
      );
    }
  };
  const ask = async (): Promise<void> => {
    const { device: of, doc: asked } = now.current;
    if (!of?.host || !reaches || now.current.isBusy) {
      return;
    }
    now.current.isBusy = true;
    setAsking(true);
    const mine = knownOf(of.id);
    try {
      const watched = (asked.watches ?? []).filter(one => one.device === of.id).map(one => one.oid);
      const live = now.current.withPorts && mine.hasPorts ? liveOids(mine.values, portsOf(mine.values)) : [];
      await readAll(of, [...new Set([...SYSTEM, ...watched, ...live])]);
      redraw();
      if (now.current.withPorts && !mine.hasPorts) {
        for (const from of PORT_TABLES) {
          take(mine, await host.service.call<Reading>(item, 'walk', { device: of.id, from, most: MOST_PORT_VALUES }));
        }
        mine.hasPorts = true;
      }
      mine.error = undefined;
    } catch (error) {
      mine.error = worded(error);
    } finally {
      now.current.isBusy = false;
      if (!now.current.isGone) {
        setAsking(false);
      }
    }
    /* another device was chosen meanwhile, which waited for this one */
    if (now.current.device && now.current.device.id !== of.id && !now.current.isGone) {
      void ask();
    }
  };
  /* what a device is asked by: where it changes, what was known of it is of another conversation */
  const reached = device && JSON.stringify({ ...device, name: '', description: '', writes: undefined });
  const lastReached = useRef(new Map<string, string>());
  useEffect(() => {
    if (device && reached) {
      const was = lastReached.current.get(device.id);
      if (was !== undefined && was !== reached) {
        known.current.delete(device.id);
      }
      lastReached.current.set(device.id, reached);
    }
    void ask();
  }, [item.id, reaches, reached, withPorts, state?.secrets.join(' '), (doc.watches ?? []).length]);
  useEffect(() => {
    if (!every || !reaches) {
      return undefined;
    }
    const timer = setInterval(() => {
      /* nobody looks at a page that is hidden */
      if (!document.hidden) {
        void ask();
      }
    }, every * 1000);
    return () => {
      clearInterval(timer);
    };
  }, [item.id, reaches, every]);

  const settled = JSON.stringify([doc.settings ?? [], doc.devices.map(one => [one.id, one.host, one.port])]);
  const compare = async (): Promise<void> => {
    try {
      const made = await host.service.call<Change[]>(item, 'journal');
      const rows = reaches ? await host.service.call<Compared[]>(item, 'compare') : [];
      if (!now.current.isGone) {
        setChanges(made);
        setCompared(rows);
      }
    } catch {
      /* the devices that do not answer say so themselves, and a page without a service has no changes */
      setCompared([]);
    }
  };
  useEffect(() => {
    if (reaches !== undefined) {
      void compare();
    }
    return host.service.on(TYPE, 'changed', body => {
      if ((body as { item: string }).item === item.id) {
        void compare();
        void ask();
      }
    });
  }, [item.id, reaches, settled]);

  return {
    reaches,
    secrets: state?.secrets ?? [],
    known: device ? knownOf(device.id) : { values: new Map(), samples: new Map() },
    of: id => known.current.get(id),
    asking,
    refresh: () => {
      if (device) {
        knownOf(device.id).hasPorts = false;
      }
      void ask();
      void compare();
    },
    walk: async root => {
      if (!device) {
        throw new Error('No device is chosen.');
      }
      const reading = await host.service.call<Reading>(item, 'walk', { device: device.id, from: root });
      const mine = knownOf(device.id);
      for (const oid of [...mine.values.keys()]) {
        if (!reading.cut && isUnder(oid, root)) {
          mine.values.delete(oid);
        }
      }
      take(mine, reading);
      redraw();
      return reading;
    },
    compared,
    changes,
    compare,
    setSecrets: secrets => {
      setState(was => ({ reaches: was?.reaches ?? false, secrets }));
    },
  };
}
