/* Where the cards of a level's canvas are, read from the level alone: the canvas draws them there, and a collaboration
   of the level sends them to its guests (collaborate/hosted.ts). */
import type { Item, Point } from './types';

/* where the cards of a level are before anyone moved them: the shared layout, the places of a model's entity types, or
   a grid */
function defaultLayout(level: Item): Point[] {
  const children = level.children || [];
  const columns = children.length > 6 ? 4 : 3;
  const placed = children.every(child => child.diagramX !== undefined);
  const hasLevels = children.some(child => child.children);
  return children.map(
    (child, i) =>
      level.shared?.get(child.id) ??
      (child.diagramX !== undefined && placed
        ? { x: child.diagramX * 1.12, y: child.diagramY ?? 0 }
        : { x: (i % columns) * 270, y: Math.floor(i / columns) * (hasLevels ? 215 : 150) }),
  );
}
/* where the cards of a level are: where a person put them, and for the rest where they are by themselves */
export const layoutOf = (level: Item): Point[] => {
  const places = defaultLayout(level);
  return (level.children || []).map((child, i) => level.own?.get(child.id) ?? places[i]);
};
