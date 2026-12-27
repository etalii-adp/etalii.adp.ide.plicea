/* The mark of a camera, and what of a scene is chosen. */
import type { Three, ThreeKit } from '../three';
import { type UsdPrim, type UsdProperty, isDictionary, metaOf } from '../../usd/read';

export interface Stage {
  readonly root: Three.Group;
  readonly zUp: boolean;
  readonly metersPerUnit: number;
  /* the first and the last time anything moves at, and how many of them a second takes; no times where nothing moves */
  readonly start: number;
  readonly end: number;
  readonly perSecond: number;
  readonly moves: boolean;
  /* places everything that moves as it is at a time */
  readonly at: (time: number) => void;
  /* the cameras of the scene, by the paths of their prims */
  readonly cameras: ReadonlyMap<string, Three.Camera>;
  /* what could not be shown, in words */
  readonly missed: readonly string[];
  /* done once every file the scene refers to was read */
  readonly loaded: Promise<void>;
}

export const RADIANS = Math.PI / 180;
/* what marks where a camera is and which way it looks (down its own -Z): a small pyramid of lines, of a size of its own
   rather than as far as the camera sees, so that it does not count as what the scene is made of */
export function cameraMark({ THREE }: ThreeKit): Three.LineSegments {
  const [w, h, d] = [0.24, 0.16, 0.45];
  const corners = [
    [-w, -h, -d],
    [w, -h, -d],
    [w, h, -d],
    [-w, h, -d],
  ] as const;
  const points: number[] = [];
  corners.forEach((corner, index) => {
    const next = corners[(index + 1) % 4] ?? corner;
    points.push(0, 0, 0, ...corner, ...corner, ...next);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0x8a8f98 }));
}
export const DEEPEST = 8;
export const folderOf = (path: string): string => (path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '');
/* a path from a folder, with its . and .. taken in; undefined where it leads above the top */
export function joined(folder: string, path: string): string | undefined {
  const parts: string[] = [];
  for (const part of `${folder}${path}`.split('/')) {
    if (part === '..') {
      if (!parts.length) {
        return undefined;
      }
      parts.pop();
    } else if (part && part !== '.') {
      parts.push(part);
    }
  }
  return parts.join('/');
}

/* a prim with what the variants it chooses add to it: what the prim writes itself wins */
export function chosen(prim: UsdPrim): { properties: readonly UsdProperty[]; children: readonly UsdPrim[] } {
  if (!prim.variantSets.length) {
    return prim;
  }
  const picks = metaOf(prim.metadata, 'variants')?.value;
  const properties = [...prim.properties];
  const children = [...prim.children];
  for (const set of prim.variantSets) {
    const pick = isDictionary(picks) ? picks.dictionary[set.name] : undefined;
    const variant = set.variants.find(one => one.name === pick) ?? (pick === undefined ? set.variants[0] : undefined);
    for (const property of variant?.properties ?? []) {
      if (!properties.some(one => one.name === property.name && one.written === property.written)) {
        properties.push(property);
      }
    }
    for (const child of variant?.children ?? []) {
      if (!children.some(one => one.name === child.name)) {
        children.push(child);
      }
    }
  }
  return { properties, children };
}
/* what a reference takes of a file: the prim it names, or the file's default prim */
export const ALL = (): boolean => true;
