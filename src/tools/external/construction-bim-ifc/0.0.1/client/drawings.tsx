/* The small drawings of what a building is made of, as the Toolbox and the rows at the left show them: 18 by 18, in
   strokes of the text's own colour. */
import type { VNode } from 'preact';

const PATHS: Readonly<Record<string, readonly string[]>> = {
  wall: ['M2 4h14v3.500H5.500V16H2z'],
  door: ['M1 14h3M14 14h3M4 14V4a10 10 0 0 1 10 10'],
  window: ['M1 7h16v4H1zM4 9h10M4 7v4M14 7v4'],
  slab: ['M2 9l7-4 7 4-7 4zM2 9v2.500l7 4 7-4V9'],
  space: ['M3 3h12v12H3z', 'M6.500 9h5'],
  roof: ['M1 5h16v2.500H1zM3.500 7.500V15M14.500 7.500V15'],
  gable: ['M1.500 10L9 3.500l7.500 6.500M4 8v7h10V8'],
  stair: ['M2 15h3.500v-3.500H9V8h3.500V4.500H16'],
  column: ['M5 2h8M5 16h8M7 2v14M11 2v14'],
  beam: ['M2 13L13 5l3 1L5 14z'],
  furniture: ['M2 7h14M4 7v7M14 7v7'],
  box: ['M9 2l6.500 3.500v7L9 16l-6.500-3.500v-7zM2.500 5.500L9 9l6.500-3.500M9 9v7'],
  storey: ['M1.500 15h15M1.500 9h15M1.500 3h15M4 3v12M14 3v12'],
  house: ['M1.500 9L9 2.500 16.500 9M3.500 7.500V15.500h11V7.500M7.500 15.500v-5h3v5'],
};
/* the lines of a room are no walls, so they are dashed */
const DASHED = new Set(['space']);

/** The drawing of a kind of part, by the name the Toolbox has for it; a box for what has none. */
export const drawn = (name: string): VNode => (
  <svg class="bim-glyph" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
    {(PATHS[name] ?? PATHS.box ?? []).map((path, index) => (
      <path key={path} d={path} stroke-dasharray={!index && DASHED.has(name) ? '2 2' : undefined} />
    ))}
  </svg>
);
/** Whether a name has a drawing here, rather than an icon of the icon set. */
export const hasDrawing = (name: string): boolean => name in PATHS;
