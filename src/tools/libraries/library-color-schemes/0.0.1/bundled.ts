/* The color schemes that come with IntelliJ IDEA (schemes/, made by refresh.mjs), and which of them it colors a text
   with where nobody chose another: those of its two default themes, Islands Light and Islands Dark. */
import schemes from './schemes/schemes.json';
import type { Scheme } from './scheme';
import { knownAs } from '../../../../core/platform/fields';

export const BUNDLED = knownAs<readonly Scheme[]>(schemes);
export const bundled = (name: string): Scheme | undefined => BUNDLED.find(one => one.name === name);
/* the scheme every other builds on, and the dark one the dark ones build on: IntelliJ IDEA finds these by name in any
   version of it */
export const [LIGHT_ROOT, DARK_ROOT] = ['Default', 'Darcula'] as const;

/* the themes of a page, and the scheme each has where nobody chose one */
export type Theme = 'light' | 'dark';
export const DEFAULTS: Readonly<Record<Theme, string>> = { light: 'Light', dark: 'Islands Dark' };

/** What a scheme is called to a person: IntelliJ IDEA shows its oldest under another name than it is kept by. */
export const shownName = (name: string): string => (name === LIGHT_ROOT ? 'Classic Light' : name);
