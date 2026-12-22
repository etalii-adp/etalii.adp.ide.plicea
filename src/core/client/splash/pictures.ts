/* The pictures of the point cloud and their colours, as the start page shows them and the About dialog shows them again
   as Plicea's picture: what was scattered, one structure, and a person and a machine working together. */
import { makeCloud, type Cloud, type Rgb } from './cloud';
import { shapeHandshake, shapeSilos, shapeStructure, type Stroke } from './shapes';

/* each picture with the colour of the theme it is drawn in */
export const PICTURES: ReadonlyArray<[colour: string, picture: Stroke[]]> = [
  ['--muted', shapeSilos()],
  ['--blue', shapeStructure()],
  ['--green', shapeHandshake()],
];

/* the cloud takes its colours from the theme, so it follows dark and light */
const rgbOf = (name: string): Rgb => {
  const h = getComputedStyle(document.documentElement).getPropertyValue(name).trim().replace('#', '');
  return h.length === 3
    ? Array.from(h).map(character => Number.parseInt(character + character, 16))
    : [0, 2, 4].map(i => Number.parseInt(h.slice(i, i + 2), 16));
};

/* the cloud of the pictures on a canvas, each held for hold milliseconds, of the given number of points */
export const pictureCloud = (canvas: HTMLCanvasElement, hold: number, points?: number): Cloud =>
  makeCloud(
    canvas,
    PICTURES.map(picture => picture[1]),
    () => ({ views: PICTURES.map(picture => rgbOf(picture[0])), accent: rgbOf('--blue') }),
    hold,
    points,
  );
