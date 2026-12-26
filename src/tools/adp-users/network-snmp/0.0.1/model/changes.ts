/* What was changed on the devices from this Plicea: each change with what was there before, so that it can be taken back
   and made again on the device, as Undo and Redo do in the document. And how the settings a document wants compare with
   what the devices say. */
import type { Setting, SettableForm } from '../document';
import { isSame, type Value } from './values';

/** A change that was made on a device. */
export interface Change {
  readonly id: string;
  readonly device: string;
  readonly oid: string;
  readonly type: SettableForm;
  readonly before: Value;
  readonly after: Value;
  readonly when: string;
  /** made, or taken back again */
  readonly state: 'made' | 'undone';
  /** whether the person chose to leave it on the device although the document no longer asks for it */
  readonly left?: boolean;
}
/** How one object of a device stands: as the document wants it, otherwise, still as a setting that was taken out of the
    document made it, or not known since the device did not answer. */
export type Standing = 'same' | 'differs' | 'left' | 'unknown';
export interface Compared {
  /** the setting that wants it; none for one that is left of a setting that is gone */
  readonly setting?: string;
  readonly device: string;
  readonly oid: string;
  readonly called: string;
  readonly type: SettableForm;
  /** what it should be: of what is left, what it was before */
  readonly wanted: Value;
  readonly now?: Value;
  readonly standing: Standing;
  /** why it is not known */
  readonly why?: string;
}
/** What an object of a device was made that no setting asks for any more: what it was before, and what it was made. */
export interface Left {
  readonly device: string;
  readonly oid: string;
  readonly type: SettableForm;
  readonly before: Value;
  readonly after: Value;
}
/** What is left on the devices of settings that are gone from the document, as after Undo. */
export function leftOf(changes: readonly Change[], settings: readonly Setting[]): Left[] {
  const wanted = new Set(settings.map(one => `${one.device} ${one.oid}`));
  const left = new Map<string, Left>();
  for (const one of changes) {
    const key = `${one.device} ${one.oid}`;
    if (one.left) {
      left.delete(key);
    } else if (one.state === 'made' && !wanted.has(key)) {
      const first = left.get(key);
      left.set(key, {
        device: one.device,
        oid: one.oid,
        type: one.type,
        before: first?.before ?? one.before,
        after: one.after,
      });
    }
  }
  return [...left.values()].filter(one => !isSame(one.before, one.after));
}
/** What came of making one object of a device what it should be. */
export interface Applied {
  readonly device: string;
  readonly oid: string;
  readonly called: string;
  readonly before?: Value;
  readonly after?: Value;
  readonly ok: boolean;
  readonly why?: string;
}
