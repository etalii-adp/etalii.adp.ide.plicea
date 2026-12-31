/* The kinds of finds, each with its icon and its color, and how sure somebody is of one. */
import type { Sure } from '../document';

export type Kind =
  'viewpoint' | 'landmark' | 'vehicle' | 'wildlife' | 'water' | 'shop' | 'stash' | 'event' | 'home' | 'secret';
export interface KindSaid {
  readonly kind: Kind;
  readonly name: string;
  readonly icon: string;
  readonly color: string;
}
export const KINDS: readonly KindSaid[] = [
  { kind: 'viewpoint', name: 'Viewpoint', icon: 'binoculars', color: 'amber' },
  { kind: 'landmark', name: 'Landmark', icon: 'lighthouse', color: 'orange' },
  { kind: 'vehicle', name: 'Vehicle', icon: 'car', color: 'blue' },
  { kind: 'wildlife', name: 'Wildlife', icon: 'paw', color: 'green' },
  { kind: 'water', name: 'On the water', icon: 'anchor', color: 'cyan' },
  { kind: 'shop', name: 'Shop', icon: 'cart', color: 'lime' },
  { kind: 'stash', name: 'Stash', icon: 'gem', color: 'purple' },
  { kind: 'event', name: 'Event', icon: 'flag', color: 'red' },
  { kind: 'home', name: 'Safehouse', icon: 'home', color: 'teal' },
  { kind: 'secret', name: 'Secret', icon: 'sparkle', color: 'pink' },
];
export const kindOf = (kind: string): KindSaid => KINDS.find(one => one.kind === kind) ?? { ...(KINDS[1] as KindSaid) };
export const isKind = (kind: string): kind is Kind => KINDS.some(one => one.kind === kind);

export const SURE: Readonly<Record<Sure, string>> = {
  seen: 'Seen it myself',
  heard: 'Heard about it',
  sketch: 'Only a sketch',
};
export const isSure = (word: string): word is Sure => Object.hasOwn(SURE, word);
