/* The kinds of finds, each with its icon and its color, and how sure somebody is of one. */
import type { Sure } from '../document';

export type Kind =
  'viewpoint' | 'landmark' | 'vehicle' | 'wildlife' | 'water' | 'shop' | 'stash' | 'event' | 'home' | 'secret';
export interface KindSaid {
  readonly kind: Kind;
  readonly name: string;
  readonly icon: string;
  readonly colour: string;
}
export const KINDS: readonly KindSaid[] = [
  { kind: 'viewpoint', name: 'Viewpoint', icon: 'binoculars', colour: 'amber' },
  { kind: 'landmark', name: 'Landmark', icon: 'lighthouse', colour: 'orange' },
  { kind: 'vehicle', name: 'Vehicle', icon: 'car', colour: 'blue' },
  { kind: 'wildlife', name: 'Wildlife', icon: 'paw', colour: 'green' },
  { kind: 'water', name: 'On the water', icon: 'anchor', colour: 'cyan' },
  { kind: 'shop', name: 'Shop', icon: 'cart', colour: 'lime' },
  { kind: 'stash', name: 'Stash', icon: 'gem', colour: 'purple' },
  { kind: 'event', name: 'Event', icon: 'flag', colour: 'red' },
  { kind: 'home', name: 'Safehouse', icon: 'home', colour: 'teal' },
  { kind: 'secret', name: 'Secret', icon: 'sparkle', colour: 'pink' },
];
export const kindOf = (kind: string): KindSaid => KINDS.find(one => one.kind === kind) ?? { ...(KINDS[1] as KindSaid) };
export const isKind = (kind: string): kind is Kind => KINDS.some(one => one.kind === kind);

export const SURE: Readonly<Record<Sure, string>> = {
  seen: 'Seen it myself',
  heard: 'Heard about it',
  sketch: 'Only a sketch',
};
export const isSure = (word: string): word is Sure => Object.hasOwn(SURE, word);
