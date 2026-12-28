/* The small drawings of what a building is made of, as the Toolbox and the rows at the left show them: 18 by 18, in
   strokes of the text's own colour. */
import type { VNode } from 'preact';
import { DASHED, PATHS } from './drawings';

/** The drawing of a kind of part, by the name the Toolbox has for it; a box for what has none. */
export const drawn = (name: string): VNode => (
  <svg class="bim-glyph" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
    {(PATHS[name] ?? PATHS.box ?? []).map((path, index) => (
      <path key={path} d={path} stroke-dasharray={!index && DASHED.has(name) ? '2 2' : undefined} />
    ))}
  </svg>
);
