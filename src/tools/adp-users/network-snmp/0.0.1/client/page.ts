/* The page of SNMP Devices: the devices at the left, each with whether it answers; and of the one that is chosen what it
   is and what of it is watched, its interfaces, all of its objects, the settings it should have beside those it has,
   what was changed on it, and how it is reached.

   A change on the page is a command of the document, as every tool's is, so that Undo and Redo of the IDE take it back
   and make it again. A device is changed by Apply alone, after a person saw what will be changed from what to what; what
   was applied is taken back on the device under History, or by undoing the setting and applying again. A device that does
   not answer, and settings that differ from the devices, are listed in the Problems. */
import type { DeepReadonly, Shown } from '../../../../../core/client/portal/tool/kit';
import type { Device, MibObject, Setting, SnmpDocument, Watch } from '../document';
import type { Change, Compared } from '../format/changes';
import type { Mib } from '../format/mib';
import type { Live } from './live';
import type { DeviceChange, WatchChange } from '../format/edits';
import type { Secret } from '../service/calls/kept';
import type { Port, Values } from '../format/ports';
import type { Value } from '../format/values';

export type SnmpShown = Shown<SnmpDocument>;
export const TABS = ['Overview', 'Interfaces', 'Browse', 'Configuration', 'History', 'Connection'] as const;
export type TabName = (typeof TABS)[number];
/** How often a device can be asked, in seconds. */
export const EVERY = [0, 2, 5, 10, 30, 60] as const;
export const USUAL_EVERY = 10;

/** The dialogs of the page, which its template draws (dialogs.tsx). */
export interface Dialogs {
  readonly apply: (page: SnmpPage, rows: readonly Compared[], done: () => void) => void;
  readonly allow: (page: SnmpPage, device: Device, done: () => void) => void;
  readonly set: (page: SnmpPage, oid: string | undefined) => void;
  readonly watch: (page: SnmpPage, watch: Watch) => void;
  readonly mib: (page: SnmpPage) => void;
}
export interface SnmpPage {
  readonly shown: SnmpShown;
  readonly doc: SnmpDocument;
  readonly mib: Mib;
  readonly locked: boolean;
  /** whether devices can be changed from this page at all */
  readonly canApply: boolean;
  readonly live: Live;
  readonly dialogs: Dialogs;
  /* the devices */
  readonly find: string;
  setFind: (find: string) => void;
  readonly devices: readonly Device[];
  readonly device: Device | undefined;
  pick: (id: string) => void;
  add: () => void;
  menu: (event: MouseEvent, id: string) => void;
  setDevice: (change: DeviceChange) => void;
  setSecret: (secret: Secret, value: string) => void;
  hasSecret: (secret: Secret) => boolean;
  /* what shows of the one that is chosen */
  readonly tab: TabName;
  chooseTab: (tab: TabName) => void;
  readonly every: number;
  setEvery: (seconds: number) => void;
  /** its values: as it answered, or, where it cannot be asked, as the document keeps them */
  readonly values: Values;
  /** when they were kept, where they are not what it answered now */
  readonly keptAt: string | undefined;
  keepValues: () => void;
  readonly ports: readonly Port[];
  readonly port: Port | undefined;
  pickPort: (index: string) => void;
  readonly watches: readonly Watch[];
  watch: (oid: string) => void;
  setWatch: (id: string, change: WatchChange) => void;
  watchMenu: (event: MouseEvent, watch: Watch) => void;
  /* what it should be */
  readonly settings: readonly Setting[];
  readonly compared: readonly Compared[];
  /** those that differ from the device, or are left on it */
  readonly waiting: readonly Compared[];
  settingOf: (oid: string) => Setting | undefined;
  /** writes down what an object should be; answers why it cannot be that */
  set: (oid: string, typed: string, more?: { note?: string; type?: Setting['type'] }) => string | undefined;
  unset: (id: string) => void;
  letGo: (row: Compared) => void;
  apply: () => void;
  readonly applying: boolean;
  /* what was changed on it */
  readonly changes: readonly Change[];
  turn: (change: Change) => void;
  readonly turning: string | undefined;
  /* its objects */
  readonly object: string;
  pickObject: (oid: string) => void;
  importMib: (text: string) => string;
  readonly modules: readonly string[];
  removeModule: (module: string) => void;
  failed: (error: unknown) => void;
  saidOf: (oid: string, value: Value | undefined) => string;
  /** what a number is called */
  called: (oid: string) => string;
  /** the object a person names, or why it is none */
  objectNamed: (name: string) => {
    readonly oid?: string | undefined;
    readonly object?: MibObject | undefined;
    readonly wrong?: string | undefined;
  };
  /** the objects that can be set, as a field offers them: those the device has, and those every device has once */
  readonly settable: readonly string[];
  readonly sized: Readonly<Record<string, string>>;
  resizeList: (event: PointerEvent) => void;
}

/* how a person looks at one document, and how much room its parts have for every one */
export interface Look {
  readonly device?: string;
  readonly tab?: TabName;
  readonly port?: string | undefined;
  readonly object?: string;
  readonly every?: number;
}
export const ROOM = 'snmp-room';
export const LEAST = 150;
export const MOST = 520;
/** Where the tree of objects begins. */
export const TREE = '1.3.6.1.2.1';
export const SYSTEM = '1.3.6.1.2.1.1';

export const plain = <T>(value: DeepReadonly<T>): T => value as T;

export const everySaid = (seconds: number): string => (seconds ? `Every ${seconds} s` : 'When asked');
