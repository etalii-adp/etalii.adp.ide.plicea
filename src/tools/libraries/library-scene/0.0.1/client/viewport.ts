/* The viewport: what is drawn of a scene or a model, looked at from a point that is turned around what is shown, with
   what is selected framed and, where it can be placed, the handles that move, turn or scale it. It knows nothing of USD
   or glTF: it is handed objects of three.js, each marked with the key of what it stands for (userData.key), and tells
   what was clicked and where a handle left an object.

   The mouse is the one map of every canvas (Peter, 2026-12-14), as far as a view in three dimensions has a use for it:
   a click selects, with Shift or Ctrl adding; the button that moves a canvas moves the view, and a right click that
   did not move opens the menu; the wheel zooms. A left drag turns the view around what it looks at, since a frame
   selects nothing in depth. */
import type { Three } from './three';

export type HandleMode = 'select' | 'move' | 'turn' | 'scale';
export interface PlacedObject {
  readonly position: readonly [number, number, number];
  /* degrees, in the order the object is turned in */
  readonly rotation: readonly [number, number, number];
  readonly scale: readonly [number, number, number];
}
export interface ViewportAsks {
  /* what was clicked, '' for nothing, and whether it is added to what is selected */
  readonly pick: (key: string, adds: boolean) => void;
  /* a handle was let go: where the object of a key is now */
  readonly placed: (key: string, at: PlacedObject) => void;
  /* the menu is asked for, over a key or over nothing */
  readonly menu: (key: string, x: number, y: number) => void;
  /* whether what a key names can be placed with the handles */
  readonly places: (key: string) => boolean;
  /* whether an object is turned around the axis that points up alone, as what stands in a building is */
  readonly upright?: boolean;
}
export interface Looked {
  readonly target: readonly [number, number, number];
  readonly distance: number;
  readonly yaw: number;
  readonly pitch: number;
}

export const DEGREES = 180 / Math.PI;
export const cssColour = (element: Element, name: string, fallback: string): string =>
  getComputedStyle(element).getPropertyValue(name).trim() || fallback;

export const visible = (object: Three.Object3D): boolean => {
  for (let one: Three.Object3D | null = object; one; one = one.parent) {
    if (!one.visible) {
      return false;
    }
  }
  return true;
};
/* lets go of what an object and everything under it holds on the graphics card */
export function dispose(root: Three.Object3D): void {
  root.traverse(object => {
    const held = object as Partial<Three.Mesh> & { dispose?: () => void };
    held.geometry?.dispose();
    const materials = Array.isArray(held.material) ? held.material : held.material ? [held.material] : [];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value && typeof value === 'object' && (value as { isTexture?: boolean }).isTexture) {
          (value as Three.Texture).dispose();
        }
      }
      material.dispose();
    }
  });
}
/** Leaves the handles the one ring around the axis that points up, or gives them all three back. */
export const turnsUpright = (handles: { showX: boolean; showZ: boolean }, only: boolean): void => {
  handles.showX = !only;
  handles.showZ = !only;
};
/** How large a square of the grid is for what is shown: ten of them, of a round size, reach past it from the middle. */
export function squareFor(box: Three.Box3): number {
  const reach = box.isEmpty()
    ? 5
    : Math.max(Math.abs(box.min.x), Math.abs(box.max.x), Math.abs(box.min.z), Math.abs(box.max.z), 1);
  return Math.pow(10, Math.ceil(Math.log10(reach / 10)));
}
/** How far away a ball of what is shown is looked at from: as far as the narrower of the two angles of view asks for,
    so that a room higher than wide shows it whole. */
export function distanceFor(radius: number, angle: number, room: HTMLElement): number {
  const up = (angle / 2) * (Math.PI / 180);
  const across = Math.atan(Math.tan(up) * ((room.clientWidth || 1) / (room.clientHeight || 1)));
  return Math.max(0.05, radius / Math.sin(Math.min(up, across))) * 1.05;
}
/** Makes a box take in everything of a scene, which is its shapes: the marks of a camera and of a light stand far from
    what they look at and light. */
export function expandByShapes(box: Three.Box3, content: Three.Object3D): void {
  content.traverse(one => {
    if ((one as Partial<Three.Mesh>).isMesh) {
      box.expandByObject(one);
    }
  });
  if (box.isEmpty()) {
    box.expandByObject(content);
  }
}
