/* The names a sheet goes by: the keys of what can be selected on it, the way that puts a card there, and what an error
   says. */
import type { ItemPlace } from './form';
import { type Sheet, cardOf } from '../../public';
import { present } from '../../../../../../core/platform/present';

/** The way to work with which a click on the plane puts a new card there. */
export const CARD_WAY = 'card';

/** What an error that refused something says. */
export const saidOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** The key of an item of a step's formula, by the step, the path to its row and its place there (s…@0.1#2); a card, a
    step and a frame are selected by their ids. */
export const itemKey = (step: string, path: string, at: number): string => `${step}@${path}#${at}`;

/** The step, path and place the key of an item names, or nothing where it is not one. */
export function partsOfKey(key: string): ItemPlace | undefined {
  const found = /^([^@\s]+)@([^#\s]*)#(\d+)$/.exec(key);
  return found
    ? { step: present(found[1], 'found[1]'), path: present(found[2], 'found[2]'), at: Number(found[3]) }
    : undefined;
}

/** The step a key is of: that of an item, else the key itself. */
export const stepKey = (key: string): string => partsOfKey(key)?.step ?? key;

/** Whether something is a card or a frame, which have a place on the plane of their own. */
export const isPlaced = (sheet: Sheet, id: string): boolean =>
  !!cardOf(sheet, id) || sheet.frames.some(frame => frame.id === id);
