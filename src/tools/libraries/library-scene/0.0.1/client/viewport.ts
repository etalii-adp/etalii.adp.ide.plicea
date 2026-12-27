/* The viewport: what is drawn of a scene or a model, looked at from a point that is turned around what is shown, with
   what is selected framed and, where it can be placed, the handles that move, turn or scale it. It knows nothing of USD
   or glTF: it is handed objects of three.js, each marked with the key of what it stands for (userData.key), and tells
   what was clicked and where a handle left an object.

   The mouse is the one map of every canvas (Peter, 2026-12-14), as far as a view in three dimensions has a use for it:
   a click selects, with Shift or Ctrl adding; the button that moves a canvas moves the view, and a right click that
   did not move opens the menu; the wheel zooms. A left drag turns the view around what it looks at, since a frame
   selects nothing in depth. */
import { addsToSelection, menuAfterPress, moveButton, wheelTurn } from '../../../../../core/client/common/tool/kit';
import type { Three, ThreeKit } from './three';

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

const DEGREES = 180 / Math.PI;
const cssColour = (element: Element, name: string, fallback: string): string =>
  getComputedStyle(element).getPropertyValue(name).trim() || fallback;

/** The view of a scene in three dimensions: its camera, which a drag turns and moves, what is picked, and its handles. */
export class Viewport {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: Three.WebGLRenderer;
  private readonly scene: Three.Scene;
  private readonly camera: Three.PerspectiveCamera;
  private readonly content: Three.Group;
  private readonly marks: Three.Group;
  private readonly grid: Three.GridHelper;
  private readonly handles;
  private readonly watching: ResizeObserver;
  private readonly target;
  private distance = 8;
  private yaw = Math.PI / 5;
  private pitch = Math.PI / 7;
  private selected: readonly string[] = [];
  private mode: HandleMode = 'select';
  private asked = false;
  private gone = false;
  private dragging = false;
  /* runs before a frame is drawn while something plays */
  private ticking: ((seconds: number) => void) | null = null;
  private last = 0;
  private through: Three.Camera | null = null;

  constructor(
    readonly host: HTMLElement,
    private readonly kit: ThreeKit,
    private asks: ViewportAsks,
  ) {
    const { THREE } = kit;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, globalThis.devicePixelRatio || 1));
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'scene-canvas';
    this.canvas.tabIndex = -1;
    host.append(this.canvas);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.01, 10_000);
    this.target = new THREE.Vector3(0, 0.5, 0);
    this.content = new THREE.Group();
    this.marks = new THREE.Group();
    const line = new THREE.Color(cssColour(host, '--ctl', '#4e5157'));
    const faint = new THREE.Color(cssColour(host, '--grid', '#33353a'));
    this.grid = new THREE.GridHelper(20, 20, line, faint);
    /* light that is always there, so that a scene without lights of its own still shows its shapes */
    const sky = new THREE.HemisphereLight(0xffffff, 0x555560, 1.1);
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(4, 8, 6);
    this.scene.add(this.grid, sky, sun, this.content, this.marks);
    this.handles = new kit.TransformControls(this.camera, this.canvas);
    this.handles.setSize(0.8);
    this.handles.addEventListener('dragging-changed', event => {
      this.dragging = !!(event as { value?: unknown }).value;
      const object = this.handles.object;
      const key = object?.userData.key as string | undefined;
      if (!this.dragging && object && key) {
        this.asks.placed(key, {
          position: [object.position.x, object.position.y, object.position.z],
          rotation: [object.rotation.x * DEGREES, object.rotation.y * DEGREES, object.rotation.z * DEGREES],
          scale: [object.scale.x, object.scale.y, object.scale.z],
        });
      }
    });
    this.handles.addEventListener('change', () => {
      this.draw();
    });
    this.scene.add(this.handles.getHelper());
    this.watching = new ResizeObserver(() => {
      this.draw();
    });
    this.watching.observe(host);
    this.canvas.addEventListener('pointerdown', this.pressed);
    this.canvas.addEventListener('wheel', this.wheeled, { passive: false });
    this.draw();
  }

  /* who is told, as the view that shows now has them */
  asking(asks: ViewportAsks): void {
    this.asks = asks;
  }

  /* ---- what is shown ---- */

  /** Shows a tree of objects in the place of what was shown. rotated: the scene's up is Z rather than Y. */
  show(root: Three.Object3D, { zUp = false, scale = 1 }: { zUp?: boolean; scale?: number } = {}): void {
    this.handles.detach();
    for (const child of [...this.content.children]) {
      this.content.remove(child);
      dispose(child);
    }
    this.content.rotation.set(zUp ? -Math.PI / 2 : 0, 0, 0);
    this.content.scale.setScalar(scale > 0 && Number.isFinite(scale) ? scale : 1);
    this.content.add(root);
    /* what frames the scene before it is first drawn measures it as it is turned and scaled here */
    this.content.updateMatrixWorld(true);
    this.through = null;
    this.select(this.selected);
  }
  /** Something of what is shown changed without the viewport being told: a picture arrived, a file was read. */
  changed(): void {
    this.select(this.selected);
  }
  objectOf(key: string): Three.Object3D | undefined {
    let found: Three.Object3D | undefined;
    this.content.traverse(object => {
      if (!found && object.userData.key === key) {
        found = object;
      }
    });
    return found;
  }

  /** Marks what is selected, and puts the handles on it where one thing is selected that can be placed. */
  select(keys: readonly string[]): void {
    const { THREE } = this.kit;
    this.selected = keys;
    for (const mark of [...this.marks.children]) {
      this.marks.remove(mark);
      dispose(mark);
    }
    const accent = new THREE.Color(cssColour(this.host, '--accent', '#3574f0'));
    const objects = keys.map(key => this.objectOf(key)).filter((one): one is Three.Object3D => !!one);
    for (const object of objects) {
      const box = new THREE.Box3().setFromObject(object);
      if (!box.isEmpty()) {
        this.marks.add(new THREE.Box3Helper(box, accent));
      }
    }
    const one = objects.length === 1 ? objects[0] : undefined;
    const key = one?.userData.key as string | undefined;
    if (one && key && this.mode !== 'select' && this.asks.places(key)) {
      this.handles.attach(one);
      this.handles.setMode(this.mode === 'move' ? 'translate' : this.mode === 'turn' ? 'rotate' : 'scale');
      this.handles.setSpace(this.mode === 'scale' ? 'local' : 'world');
      const up = this.mode === 'turn' && !!this.asks.upright;
      this.handles.showX = !up;
      this.handles.showZ = !up;
    } else {
      this.handles.detach();
    }
    this.draw();
  }
  work(mode: HandleMode): void {
    this.mode = mode;
    this.select(this.selected);
  }

  /* ---- the point it is looked at from ---- */

  looked(): Looked {
    return {
      target: [this.target.x, this.target.y, this.target.z],
      distance: this.distance,
      yaw: this.yaw,
      pitch: this.pitch,
    };
  }
  look(at: Looked): void {
    this.target.set(...at.target);
    this.distance = at.distance;
    this.yaw = at.yaw;
    this.pitch = at.pitch;
    this.through = null;
    this.draw();
  }
  /** Looks at everything, or at what some keys name, from where it is looked at now. */
  frame(keys: readonly string[] = []): void {
    const { THREE } = this.kit;
    const box = new THREE.Box3();
    const objects = keys.map(key => this.objectOf(key)).filter((one): one is Three.Object3D => !!one);
    for (const object of objects) {
      box.expandByObject(object);
    }
    if (!objects.length) {
      /* everything is its shapes: the marks of a camera and of a light stand far from what they look at and light */
      this.content.traverse(one => {
        if ((one as Three.Mesh).isMesh) {
          box.expandByObject(one);
        }
      });
      if (box.isEmpty()) {
        box.expandByObject(this.content);
      }
    }
    if (box.isEmpty()) {
      this.target.set(0, 0.5, 0);
      this.distance = 8;
    } else {
      const sphere = box.getBoundingSphere(new THREE.Sphere());
      this.target.copy(sphere.center);
      /* as far as the narrower of the two angles of view asks for, so that a room higher than wide shows it whole */
      const up = (this.camera.fov / 2) * (Math.PI / 180);
      const across = Math.atan(Math.tan(up) * ((this.host.clientWidth || 1) / (this.host.clientHeight || 1)));
      this.distance = Math.max(0.05, sphere.radius / Math.sin(Math.min(up, across))) * 1.05;
    }
    this.through = null;
    this.fitGrid();
    this.draw();
  }
  /* the grid is as large as what is shown asks for: ten squares of a round size each way from the middle */
  private fitGrid(): void {
    const { THREE } = this.kit;
    const box = new THREE.Box3().expandByObject(this.content);
    const reach = box.isEmpty()
      ? 5
      : Math.max(Math.abs(box.min.x), Math.abs(box.max.x), Math.abs(box.min.z), Math.abs(box.max.z), 1);
    const square = Math.pow(10, Math.ceil(Math.log10(reach / 10)));
    this.grid.scale.setScalar(square);
  }
  /** Looks through a camera of the scene, or from the viewport's own point again for null. */
  lookThrough(camera: Three.Camera | null): void {
    this.through = camera;
    this.draw();
  }

  /* ---- time ---- */

  /** Runs something before each frame, as the playing of an animation, until it is told null. */
  play(tick: ((seconds: number) => void) | null): void {
    this.ticking = tick;
    this.last = 0;
    this.draw();
  }

  /* ---- drawing ---- */

  draw(): void {
    if (this.asked || this.gone) {
      return;
    }
    this.asked = true;
    requestAnimationFrame(now => {
      this.asked = false;
      if (this.gone) {
        return;
      }
      if (this.ticking) {
        this.ticking(this.last ? (now - this.last) / 1000 : 0);
        this.last = now;
      }
      this.render();
      if (this.ticking) {
        this.draw();
      }
    });
  }
  /** Draws now, as a test or a picture of the view needs it. */
  render(): void {
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    const size = this.renderer.getSize(new this.kit.THREE.Vector2());
    if (size.x !== width || size.y !== height) {
      this.renderer.setSize(width, height, false);
      this.canvas.style.width = `${width}px`;
      this.canvas.style.height = `${height}px`;
    }
    const pitch = Math.max(-1.55, Math.min(1.55, this.pitch));
    this.camera.aspect = width / height;
    this.camera.near = Math.max(0.001, this.distance / 1000);
    this.camera.far = Math.max(1000, this.distance * 100);
    this.camera.position.set(
      this.target.x + this.distance * Math.cos(pitch) * Math.sin(this.yaw),
      this.target.y + this.distance * Math.sin(pitch),
      this.target.z + this.distance * Math.cos(pitch) * Math.cos(this.yaw),
    );
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();
    const through = this.through;
    if (through && 'aspect' in through) {
      (through as Three.PerspectiveCamera).aspect = width / height;
      (through as Three.PerspectiveCamera).updateProjectionMatrix();
    }
    this.renderer.render(this.scene, through ?? this.camera);
  }

  /* ---- the pointer ---- */

  private keyAt(event: { clientX: number; clientY: number }): string {
    const { THREE } = this.kit;
    const box = this.canvas.getBoundingClientRect();
    const at = new THREE.Vector2(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      -((event.clientY - box.top) / box.height) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(at, this.through ?? this.camera);
    for (const hit of ray.intersectObject(this.content, true)) {
      if (!visible(hit.object)) {
        continue;
      }
      for (let object: Three.Object3D | null = hit.object; object; object = object.parent) {
        if (typeof object.userData.key === 'string') {
          return object.userData.key;
        }
      }
    }
    return '';
  }

  private readonly pressed = (event: PointerEvent): void => {
    this.canvas.focus({ preventScroll: true });
    /* a press on a handle is the handles' own */
    if (this.dragging || (event.button === 0 && this.handles.axis)) {
      return;
    }
    const moves = event.button === moveButton();
    if (!moves && event.button !== 0) {
      return;
    }
    const menu = menuAfterPress(event);
    const from = { x: event.clientX, y: event.clientY };
    let moved = false;
    let before = from;
    const move = (to: PointerEvent): void => {
      if (to.pointerId !== event.pointerId || this.dragging) {
        return;
      }
      if (!moved && Math.hypot(to.clientX - from.x, to.clientY - from.y) < 4) {
        return;
      }
      moved = true;
      const dx = to.clientX - before.x;
      const dy = to.clientY - before.y;
      before = { x: to.clientX, y: to.clientY };
      this.through = null;
      if (moves) {
        this.pan(dx, dy);
      } else {
        this.yaw -= dx * 0.008;
        this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch + dy * 0.008));
      }
      this.draw();
    };
    const up = (at: PointerEvent): void => {
      if (at.pointerId !== event.pointerId) {
        return;
      }
      removeEventListener('pointermove', move, true);
      removeEventListener('pointerup', up, true);
      removeEventListener('pointercancel', up, true);
      menu(moved);
      if (moved || at.type === 'pointercancel') {
        return;
      }
      const key = this.keyAt(at);
      if (moves) {
        if (key && !this.selected.includes(key)) {
          this.asks.pick(key, false);
        }
        this.asks.menu(key, at.clientX, at.clientY);
      } else if (!this.dragging) {
        this.asks.pick(key, addsToSelection(at));
      }
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
    addEventListener('pointercancel', up, true);
  };
  private pan(dx: number, dy: number): void {
    const { THREE } = this.kit;
    const perPixel =
      (2 * this.distance * Math.tan((this.camera.fov / 2) * (Math.PI / 180))) / Math.max(1, this.host.clientHeight);
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    this.target.addScaledVector(right, -dx * perPixel).addScaledVector(up, dy * perPixel);
  }
  private readonly wheeled = (event: WheelEvent): void => {
    event.preventDefault();
    const turn = wheelTurn(event);
    this.through = null;
    if (turn.does === 'move') {
      this.pan(-turn.dx, -turn.dy);
    } else {
      this.distance = Math.max(0.01, Math.min(100_000, this.distance / turn.factor));
    }
    this.draw();
  };

  /** A picture of what shows, as a PNG file in a data address. */
  picture(): string {
    this.render();
    return this.canvas.toDataURL('image/png');
  }

  dispose(): void {
    this.gone = true;
    this.ticking = null;
    this.watching.disconnect();
    this.canvas.removeEventListener('pointerdown', this.pressed);
    this.canvas.removeEventListener('wheel', this.wheeled);
    this.handles.detach();
    this.handles.dispose();
    dispose(this.scene);
    this.renderer.dispose();
    this.canvas.remove();
  }
}

const visible = (object: Three.Object3D): boolean => {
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
