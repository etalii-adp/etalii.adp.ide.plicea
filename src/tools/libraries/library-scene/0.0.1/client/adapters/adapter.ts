/* What the page of a scene tool asks of the format it shows: USD or glTF. The page itself (opened.ts) knows neither: it
   draws the outline, the viewport, the time bar, the Properties and the menus of what an adapter hands it, and writes
   the text an adapter makes of a change. The document is the text of the file, which is base64 for a .glb file. */
import type {
  Followed,
  MenuEntry,
  PropSheet,
  Sheets,
  Shown,
  ToolboxGroup,
  ToolHost,
  Item,
} from '../../../../../../core/client/portal/tool/kit';
import type { Files } from '../gltf-stage';
import type { Three, ThreeKit } from '../three';
import type { PlacedObject } from '../viewport';

/* the document of a scene tool, as the editor of the page holds it */
export interface Box {
  text: string;
}
export interface Row {
  readonly key: string;
  readonly name: string;
  readonly icon: string;
  /* what it is, said after its name */
  readonly note?: string;
  readonly depth: number;
  /* a row that is not drawn in the viewport, as one that is switched off */
  readonly dim?: boolean;
}
/* a tab of the outline, with its rows */
export interface Section {
  readonly id: string;
  readonly label: string;
  readonly rows: readonly Row[];
  /* what it says where it has no rows */
  readonly none: string;
}
export interface ShownFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly line?: number;
  readonly key?: string;
}
/* what plays: the animations there are, how long each is in seconds, and putting everything where it is at a moment */
export interface Clip {
  readonly id: string;
  readonly label: string;
  readonly seconds: number;
  /* the seconds between two moments that can be stopped at, where the format counts time in steps */
  readonly step?: number;
}
/* the moment that shows: so many seconds into an animation */
export interface Moment {
  readonly clip: string;
  readonly seconds: number;
}
export interface Playing {
  readonly clips: readonly Clip[];
  readonly at: (clip: string, seconds: number) => void;
  /* what a moment is called, as a time code of USD; seconds where it is not given */
  readonly said?: (clip: string, seconds: number) => string;
  /* the camera a moment is seen through, by its key, where what plays says so: '' for the viewport's own point */
  readonly through?: (clip: string, seconds: number) => string | undefined;
  /* what is said under the picture at a moment */
  readonly caption?: (clip: string, seconds: number) => string;
}
/* what a click on something in the viewport does where it selects nothing: it goes to a moment, or says a text */
export interface Pressed {
  readonly moment?: Moment;
  readonly says?: string;
}
/* a document that is held as something else than the text of its file, as the data of a YAML file: how its text is
   taken from it and put into it, and what a new one holds */
export interface Holds {
  readonly text: (held: Box) => string;
  readonly put: (held: Box, text: string) => void;
  readonly empty: () => Box;
}
/** The text of a document as its adapter holds it. */
export const textIn = (adapter: { readonly holds?: Holds }, held: Box): string =>
  adapter.holds ? adapter.holds.text(held) : held.text;
/** Puts the text of a document into what holds it. */
export function putIn(adapter: { readonly holds?: Holds }, held: Box, text: string): void {
  if (adapter.holds) {
    adapter.holds.put(held, text);
  } else {
    held.text = text;
  }
}
export interface Built {
  readonly root: Three.Object3D;
  readonly zUp: boolean;
  readonly scale: number;
  readonly cameras: ReadonlyMap<string, Three.Camera>;
  readonly playing?: Playing;
  /* what could not be shown, in words, as it is known now */
  readonly missed: () => readonly string[];
  readonly loaded: Promise<void>;
  /* told once what was built is drawn no more, to let go of what it holds */
  readonly gone?: () => void;
}
/* what a menu or the Toolbox works with */
export interface Working {
  readonly host: ToolHost;
  readonly item: Item;
  readonly change: Shown<Box>['change'];
  readonly pick: (keys: readonly string[]) => void;
  readonly locked: boolean;
  /* looks at what some keys name, and through a camera of the scene, or from the viewport's own point for '' */
  readonly frame: (keys: readonly string[]) => void;
  readonly through: (camera: string) => void;
  /* the moment that shows */
  readonly moment: Moment;
  /* shows another moment */
  readonly go: (moment: Moment) => void;
}
/* the keys of a format that keeps what moves as values at times a person sets */
export interface Keys<P> {
  /* the moments, in seconds into the animation that shows, at which what some keys name has a key */
  readonly at: (parsed: P, keys: readonly string[], moment: Moment) => readonly number[];
  /* whether a key can be set of what some keys name */
  readonly takes: (parsed: P, keys: readonly string[], moment: Moment) => boolean;
  /* sets a key of what some keys name at the moment, as it is there; and takes the key at the moment away */
  readonly set: (text: string, keys: readonly string[], moment: Moment) => string;
  readonly remove: (text: string, keys: readonly string[], moment: Moment) => string;
}
export interface Adapter<P> {
  /* what the tool calls what it shows: the scene, the model */
  readonly word: string;
  /* a format that is looked at and not changed: the Toolbox offers no way to move, turn or scale */
  readonly viewOnly?: boolean;
  /* how the document is held, where that is not as the text of its file */
  readonly holds?: Holds;
  /* what a click on something in the viewport does in place of selecting it, where it does something */
  readonly pressed?: (parsed: P, key: string) => Pressed | undefined;
  readonly empty: () => string;
  /* where what its keys name went when somebody else changed the document, of a format whose keys are places in it */
  readonly follow?: Followed<Box>;
  /* the document read; it never throws */
  readonly read: (text: string) => P;
  /* why nothing can be drawn of it, where that is so */
  readonly unreadable: (parsed: P) => string | undefined;
  readonly sections: (parsed: P) => readonly Section[];
  readonly findings: (parsed: P) => readonly ShownFinding[];
  readonly build: (kit: ThreeKit, parsed: P, files: Files, redraw: () => void) => Promise<Built>;
  /* whether the handles of the viewport place what a key names, and the text once they did */
  readonly places: (parsed: P, key: string) => boolean;
  readonly placed: (text: string, key: string, at: PlacedObject, moment: Moment) => string;
  readonly keys?: Keys<P>;
  readonly all: (parsed: P) => string[];
  readonly remove: (text: string, keys: readonly string[]) => string;
  readonly sheet: (text: string, parsed: P, key: string, sheets: Sheets<Box>, moment: Moment) => PropSheet | null;
  readonly offers: readonly ToolboxGroup[];
  /* adds an entry of the Toolbox; answers the text and the keys of what it made */
  readonly add: (text: string, entry: string, picked: readonly string[]) => { text: string; keys: readonly string[] };
  readonly menu: (text: string, parsed: P, keys: readonly string[], working: Working) => MenuEntry[];
  /* one line for the status bar */
  readonly summary: (parsed: P) => string;
}

/* ---- what the adapters share ---- */

const hex = (share: number): string =>
  Math.round(Math.max(0, Math.min(1, share)) * 255)
    .toString(16)
    .padStart(2, '0');
/** A colour of three shares from 0 to 1 as #rrggbb. */
export const hexOf = (colour: readonly number[] | undefined): string =>
  colour && colour.length >= 3 ? `#${hex(colour[0] ?? 0)}${hex(colour[1] ?? 0)}${hex(colour[2] ?? 0)}` : '';
/** The three shares of a colour written as #rgb or #rrggbb; nothing for anything else. */
export function sharesOf(said: string): [number, number, number] | undefined {
  const text = said.trim().replace(/^#/, '');
  const full = /^[0-9a-fA-F]{3}$/.test(text)
    ? text
        .split('')
        .map(one => one + one)
        .join('')
    : text;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return undefined;
  }
  const part = (at: number): number => Math.round((Number.parseInt(full.slice(at, at + 2), 16) / 255) * 1000) / 1000;
  return [part(0), part(2), part(4)];
}
/** A number as a field of the Properties shows it. */
export const shown = (value: number): string => String(Math.round(value * 1e4) / 1e4 || 0);
/** What was typed into a number field, where it is a number. */
export function typedNumber(value: string): number | undefined {
  const number = Number(value.trim().replace(',', '.'));
  return value.trim() && Number.isFinite(number) ? number : undefined;
}
/** Why something could not be done, as the Problems say it. */
export const why = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/* ---- the moment that shows of each open document, which its Properties read ---- */

const moments = new Map<string, Moment>();
/** The moment that shows of a document, by the id of its item: the start where it was never moved. */
export const momentOf = (item: string): Moment => moments.get(item) ?? { clip: '', seconds: 0 };
/** Keeps the moment that shows of a document, or forgets it once its page is taken down. */
export function keepMoment(item: string, moment: Moment | null): void {
  if (moment) {
    moments.set(item, moment);
  } else {
    moments.delete(item);
  }
}
