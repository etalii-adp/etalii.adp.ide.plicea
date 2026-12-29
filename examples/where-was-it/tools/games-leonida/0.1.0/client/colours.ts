/* The colors of the map: the ground by how high it is, the sea, and what a question lights up. A map has colors of its
   own, as an atlas has, so that it reads the same in a light and in a dark theme. */
export type Rgb = readonly [red: number, green: number, blue: number];

/** The color of the ground at a height, in meters: from the green of the shore to the pale of the tops. */
export const HEIGHTS: ReadonlyArray<readonly [meters: number, colour: Rgb]> = [
  [0, [18, 84, 92]],
  [30, [22, 122, 118]],
  [90, [44, 110, 168]],
  [180, [98, 84, 196]],
  [300, [168, 70, 190]],
  [430, [236, 74, 148]],
  [560, [255, 134, 104]],
  [720, [255, 214, 150]],
];
export const SEA: Rgb = [7, 11, 32];
export const SURF: Rgb = [30, 196, 204];
export const SHORE: Rgb = [176, 255, 244];
export const LINE: Rgb = [255, 255, 255];
/** Where a question is true, and what it leaves of the rest. */
export const FOUND: Rgb = [255, 220, 96];
export const LEFT: Rgb = [5, 7, 20];
export const SLAB = 0x0a0f24;
/** What stands behind the map. */
export const ROOM = 'radial-gradient(120% 90% at 50% 38%, #1b1f4a 0%, #0c0f2a 46%, #05060f 100%)';
export const KIND_COLOURS: Readonly<Record<string, string>> = {
  amber: '#ffc247',
  orange: '#ff8f4a',
  blue: '#5aa9ff',
  green: '#5fe08a',
  cyan: '#45e0f0',
  lime: '#c2f04a',
  purple: '#b68cff',
  red: '#ff6470',
  teal: '#3fd8c0',
  pink: '#ff7ad1',
};
export const ROUTE_COLOURS: Readonly<Record<string, string>> = {
  car: '#ffd65a',
  boat: '#45e0f0',
  foot: '#5fe08a',
  air: '#ff7ad1',
};
