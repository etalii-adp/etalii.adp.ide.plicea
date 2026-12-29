/* The map in 3D. The ground is one sheet with the picture of the map on it; flat it is a map seen from above, and
   unfolded every point of it rises to its height, from the middle outward. What stands on the map (the places, the
   heights, the names, the routes) is drawn over it and follows it wherever it is looked at from. */
import { nth } from '../../../../../core/platform/present';
import { addsToSelection, movesFromAnywhere, spaceHeld, wheelTurn } from '../../../../../core/client/portal/tool/kit';
import type { Three, ThreeKit } from '../../../../libraries/library-scene/0.0.1/client/public';
import { type At, TALL, WIDTH } from '../document';
import type { Base } from '../model/base';
import { COLS, type Ground, ROWS, STEP, valueAt } from '../model/ground';
import type { Spot } from '../model/shapes';
import { BaseLayer } from './base-layer';
import { SLAB } from './colours';
import { paintFound, paintGround } from './paint';

/** Where the map is looked at from: the place in the middle, round and down by how much, from how far, and whether the
    ground is unfolded. */
export interface Looked {
  readonly x: number;
  readonly y: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly distance: number;
  readonly relief: boolean;
}
/** A line that lies on the ground, as a route does. */
export interface Lined {
  readonly id: string;
  readonly points: readonly Spot[];
  readonly colour: string;
  readonly picked?: boolean;
  readonly dashed?: boolean;
  /** Whether it goes through the air, above the ground. */
  readonly flies?: boolean;
}
export interface StageAsks {
  /** A click on the map where nothing stands, at a place of it. */
  readonly clicked: (spot: At, event: PointerEvent) => void;
  /** A frame was drawn around what stands within these borders of the page. */
  readonly framed: (left: number, top: number, right: number, bottom: number, adds: boolean) => void;
  /** The pointer is over a place of the map, or over none. */
  readonly over: (spot: At | undefined) => void;
  /** It is looked at from elsewhere, or it unfolded or folded. */
  readonly looked: () => void;
  /** A flight along a way is at a place of it, or has ended. */
  readonly flown?: (spot: At | undefined) => void;
}
/** How much higher the ground is drawn than it is, so that a hill shows. */
const RAISED = 3.2;
const VIEW = 24;
const [FLAT, TILTED] = [1.552, 0.74];
const FAR = 3500;
/* from how close by the view turns round the ground itself, and not round the sea under it */
const CLOSE = 420;
const HOME: Looked = { x: WIDTH / 2, y: TALL / 2, yaw: 0, pitch: FLAT, distance: FAR, relief: false };
const eased = (part: number): number => part * part * (3 - 2 * part);
const stages = new Set<Stage>();
/** The place of a map under a point of the page, for what is dropped there. */
export function spotUnder(x: number, y: number): At | undefined {
  for (const stage of stages) {
    const spot = stage.within(x, y) ? stage.spotAt(x, y) : undefined;
    if (spot) {
      return spot;
    }
  }
  return undefined;
}
/** The middle of a map that shows, for what is added without a place. */
export const middleShown = (): At | undefined => [...stages][0]?.middle();

/** The map of one page, drawn in 3D. */
export class Stage {
  readonly canvas: HTMLCanvasElement;
  /** What stands on the map, drawn by the page: each element that says where it is, is put there. */
  marks: HTMLElement | null = null;
  private readonly kit: ThreeKit;
  private readonly host: HTMLElement;
  private readonly asks: StageAsks;
  private readonly renderer: Three.WebGLRenderer;
  private readonly scene: Three.Scene;
  private readonly camera: Three.PerspectiveCamera;
  private readonly shape: Three.PlaneGeometry;
  private readonly picture: Three.CanvasTexture;
  private readonly paper = document.createElement('canvas');
  private readonly foundAt = new Uint8Array(COLS * ROWS * 4);
  private readonly found: Three.DataTexture;
  private readonly veil: Three.Mesh;
  private readonly veiled: Three.MeshBasicMaterial;
  private readonly lines: SVGSVGElement;
  private readonly band: HTMLDivElement;
  private readonly watching: ResizeObserver;
  private ground: Ground | undefined;
  private layer: BaseLayer | undefined;
  private based: Base | undefined;
  private drawn: readonly Lined[] = [];
  private is: Looked;
  private to: Looked;
  /* how far the ground is unfolded, from 0 to 1, and around which place */
  private risen = 0;
  private around: Spot = [WIDTH / 2, TALL / 2];
  private shaped = -1;
  private lit = 0;
  private lights = false;
  private asked = 0;
  private last = 0;
  private time = 0;
  /* a flight along a way: its points, how far each is along it, and how far the flight is */
  private flight: { points: readonly At[]; far: number[]; at: number; speed: number } | undefined;
  private held: { x: number; y: number; moves: boolean; moved: boolean; from: Looked } | undefined;

  constructor(host: HTMLElement, kit: ThreeKit, asks: StageAsks, looked?: Looked) {
    const { THREE } = kit;
    this.kit = kit;
    this.host = host;
    this.asks = asks;
    this.is = this.to = looked ?? HOME;
    this.risen = this.is.relief ? 1 : 0;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, globalThis.devicePixelRatio || 1));
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'games-leonida-canvas';
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(VIEW, 1, 4, 20000);
    this.shape = new THREE.PlaneGeometry(WIDTH, TALL, COLS - 1, ROWS - 1);
    this.shape.rotateX(-Math.PI / 2);
    this.picture = new THREE.CanvasTexture(this.paper);
    this.picture.colorSpace = THREE.SRGBColorSpace;
    this.picture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.found = new THREE.DataTexture(this.foundAt, COLS, ROWS, THREE.RGBAFormat);
    this.found.magFilter = THREE.LinearFilter;
    this.found.minFilter = THREE.LinearFilter;
    this.veiled = new THREE.MeshBasicMaterial({
      map: this.found,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      opacity: 0,
    });
    this.veil = new THREE.Mesh(this.shape, this.veiled);
    this.veil.visible = false;
    this.veil.renderOrder = 2;
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(WIDTH + 14, 46, TALL + 14),
      new THREE.MeshBasicMaterial({ color: SLAB }),
    );
    slab.position.y = -23.6;
    this.scene.add(new THREE.Mesh(this.shape, new THREE.MeshBasicMaterial({ map: this.picture })), this.veil, slab);
    this.lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.lines.setAttribute('class', 'games-leonida-lines');
    this.band = document.createElement('div');
    this.band.className = 'games-leonida-band';
    this.band.hidden = true;
    host.prepend(this.canvas, this.lines, this.band);
    this.watching = new ResizeObserver(() => {
      this.draw();
    });
    this.watching.observe(host);
    this.canvas.addEventListener('pointerdown', this.pressed);
    this.canvas.addEventListener('pointermove', this.hovered);
    this.canvas.addEventListener('pointerleave', this.left);
    this.canvas.addEventListener('wheel', this.wheeled, { passive: false });
    this.canvas.addEventListener('contextmenu', this.noMenu);
    stages.add(this);
    this.draw();
  }

  /* ---- what it is asked ---- */

  /** Shows another ground: its picture is painted anew, and its shape follows. */
  show(ground: Ground): void {
    if (ground !== this.ground) {
      this.ground = ground;
      paintGround(ground, this.paper, this.based);
      this.picture.dispose();
      this.picture.needsUpdate = true;
      this.shaped = -1;
      this.draw();
    }
  }
  /** Shows a base map over the ground, or takes it away. */
  base(base: Base | undefined): void {
    if (base !== this.based) {
      this.based = base;
      this.layer?.dispose();
      this.layer = base && this.ground ? new BaseLayer(this.kit, base, this.ground.unit) : undefined;
      if (this.layer) {
        this.scene.add(this.layer.group);
      }
      if (this.ground) {
        paintGround(this.ground, this.paper, base);
        /* the picture has another size with a base map than without */
        this.picture.dispose();
        this.picture.needsUpdate = true;
      }
      this.shaped = -1;
      this.draw();
    }
  }
  /** Lights the points of the ground a question is true at, and leaves the rest in the dark; nothing lights all. */
  light(where: Uint8Array | undefined): void {
    this.lights = !!where;
    if (where) {
      this.foundAt.set(paintFound(where));
      this.found.needsUpdate = true;
    }
    this.draw();
  }
  /** The lines that lie on the ground. */
  line(lines: readonly Lined[]): void {
    this.drawn = lines;
    this.draw();
  }
  /** Unfolds the ground to its heights from a place outward, or folds it flat again. */
  unfold(relief: boolean, around?: Spot): void {
    this.around = around ?? [this.to.x, this.to.y];
    const tilt = relief ? Math.min(this.to.pitch, TILTED) : FLAT;
    this.to = {
      ...this.to,
      relief,
      pitch: tilt,
      yaw: relief ? this.to.yaw || -0.32 : 0,
      distance: this.fitting() * (relief ? 0.86 : 1),
    };
    this.asks.looked();
    this.draw();
  }
  /** Goes to look at it from elsewhere, without a jump. */
  fly(to: Partial<Looked>): void {
    this.to = { ...this.to, ...to };
    this.draw();
  }
  /** Flies low along a way, looking ahead, as somebody who goes it would; unfolds the ground for it. */
  flyAlong(points: readonly At[]): void {
    const far: number[] = [];
    points.forEach((point, at) => {
      far.push(
        at ? nth(far, at - 1) + Math.hypot(point[0] - nth(points, at - 1)[0], point[1] - nth(points, at - 1)[1]) : 0,
      );
    });
    const long = far[far.length - 1] ?? 0;
    if (long <= 0) {
      return;
    }
    /* a short way takes a quarter of a minute and a long one three quarters */
    this.flight = { points, far, at: 0, speed: long / Math.max(14, Math.min(45, long / 9)) };
    this.to = { ...this.to, relief: true };
    this.asks.looked();
    this.draw();
  }
  /** Ends a flight where it is. */
  land(): void {
    if (this.flight) {
      this.flight = undefined;
      this.asks.flown?.(undefined);
    }
  }
  get flying(): boolean {
    return !!this.flight;
  }
  /* where a flight is so far along its way */
  private flownAt(far: number): At {
    const { points, far: fars } = this.flight ?? { points: [], far: [] };
    let at = 1;
    while (at < fars.length - 1 && nth(fars, at) < far) {
      at++;
    }
    const [a, b] = [nth(points, at - 1), nth(points, at)];
    const part = Math.max(
      0,
      Math.min(1, (far - nth(fars, at - 1)) / Math.max(1e-6, nth(fars, at) - nth(fars, at - 1))),
    );
    return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
  }
  /* a flight goes on: the view follows from behind and above, turned to where the way goes */
  private flies(seconds: number): boolean {
    const { flight } = this;
    if (!flight) {
      return false;
    }
    const long = nth(flight.far, flight.far.length - 1);
    flight.at = Math.min(long, flight.at + flight.speed * seconds);
    const [here, ahead] = [this.flownAt(flight.at), this.flownAt(Math.min(long, flight.at + 14))];
    let yaw = this.to.yaw;
    if (Math.hypot(ahead[0] - here[0], ahead[1] - here[1]) > 0.5) {
      const wanted = Math.atan2(here[0] - ahead[0], here[1] - ahead[1]);
      /* the short way round */
      yaw += Math.atan2(Math.sin(wanted - yaw), Math.cos(wanted - yaw));
    }
    this.to = { x: here[0], y: here[1], yaw, pitch: 0.27, distance: 84, relief: true };
    this.asks.flown?.([Math.round(here[0] * 10) / 10, Math.round(here[1] * 10) / 10]);
    if (flight.at >= long) {
      this.land();
      this.asks.looked();
    }
    return true;
  }
  /** Turns it by as much as a pointer was dragged. */
  turn(round: number, down: number): void {
    const pitch = Math.max(0.22, Math.min(FLAT, this.to.pitch + down));
    this.is = this.to = { ...this.to, yaw: this.to.yaw + round, pitch };
    this.asks.looked();
    this.draw();
  }
  home(): void {
    this.to = { ...HOME, relief: this.to.relief, pitch: this.to.relief ? TILTED : FLAT, distance: this.fitting() };
    this.asks.looked();
    this.draw();
  }
  looked(): Looked {
    return this.to;
  }
  middle(): At {
    return [Math.round(this.to.x), Math.round(this.to.y)];
  }
  dispose(): void {
    cancelAnimationFrame(this.asked);
    this.asked = -1;
    stages.delete(this);
    this.watching.disconnect();
    this.renderer.dispose();
    this.layer?.dispose();
    this.shape.dispose();
    this.picture.dispose();
    this.found.dispose();
    this.canvas.remove();
    this.lines.remove();
    this.band.remove();
  }

  /* ---- where things are ---- */

  /* how far the ground has risen at a place: it rises in a wave from where it was unfolded */
  private riseAt(x: number, y: number): number {
    if (this.risen <= 0 || this.risen >= 1) {
      return this.risen;
    }
    const far = Math.hypot(x - this.around[0], y - this.around[1]) / 1100;
    return eased(Math.max(0, Math.min(1, (this.risen * 1.9 - far) / 0.9)));
  }
  /* how high a place is drawn, in steps of the sketch */
  private liftAt(spot: Spot): number {
    const { ground } = this;
    return ground ? (valueAt(ground.meters, spot) / ground.unit) * RAISED * this.riseAt(spot[0], spot[1]) : 0;
  }
  /** Where on the page's view a place of the map is drawn, so far above the ground; nothing where it is behind. */
  placeOf(spot: Spot, above = 0): readonly [x: number, y: number] | undefined {
    const at = new this.kit.THREE.Vector3(spot[0] - WIDTH / 2, this.liftAt(spot) + above, spot[1] - TALL / 2);
    at.project(this.camera);
    const { clientWidth: width, clientHeight: height } = this.host;
    return at.z > 1 ? undefined : [((at.x + 1) * width) / 2, ((1 - at.y) * height) / 2];
  }
  within(x: number, y: number): boolean {
    const box = this.canvas.getBoundingClientRect();
    return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
  }
  /** The place of the map under a point of the page: where a look from there first meets the ground. */
  spotAt(x: number, y: number): At | undefined {
    const { THREE } = this.kit;
    const box = this.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(
      new THREE.Vector2(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2),
      this.camera,
    );
    const { origin, direction } = ray.ray;
    if (direction.y >= -1e-4) {
      return undefined;
    }
    const under = (far: number): number => {
      const [px, pz] = [origin.x + direction.x * far + WIDTH / 2, origin.z + direction.z * far + TALL / 2];
      const inside = px >= 0 && pz >= 0 && px <= WIDTH && pz <= TALL;
      return origin.y + direction.y * far - (inside ? this.liftAt([px, pz]) : 0);
    };
    const end = -origin.y / direction.y;
    let [before, after] = [Math.max(0, end - 2600), end];
    for (let far = before; far <= end; far += 6) {
      if (under(far) <= 0) {
        after = far;
        break;
      }
      before = far;
    }
    for (let time = 0; time < 8; time++) {
      const half = (before + after) / 2;
      [before, after] = under(half) > 0 ? [half, after] : [before, half];
    }
    const [px, pz] = [origin.x + direction.x * after + WIDTH / 2, origin.z + direction.z * after + TALL / 2];
    return px < 0 || pz < 0 || px > WIDTH || pz > TALL
      ? undefined
      : [Math.round(px * 10) / 10, Math.round(pz * 10) / 10];
  }
  /* from how far the whole map fits the view */
  private fitting(): number {
    const { clientWidth: width, clientHeight: height } = this.host;
    const half = Math.tan(((VIEW / 2) * Math.PI) / 180);
    return Math.max((TALL * 1.08) / 2 / half, (WIDTH * 1.08) / 2 / half / Math.max(0.2, width / Math.max(1, height)));
  }

  /* ---- drawing ---- */

  /** Asks for a frame; while something moves, each frame asks for the next. */
  draw(): void {
    if (this.asked === 0) {
      this.asked = requestAnimationFrame(this.frame);
    }
  }
  private readonly frame = (now: number): void => {
    this.asked = 0;
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) {
      return;
    }
    const seconds = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.time += seconds;
    const flying = this.flies(seconds);
    const moving = this.move(seconds) || flying;
    this.rise();
    this.look(width, height);
    this.veil.visible = this.lit > 0.004;
    /* what is found breathes, so that the eye goes there */
    this.veiled.opacity = this.lit * (0.86 + 0.14 * Math.sin(this.time * 2.6));
    this.renderer.render(this.scene, this.camera);
    this.lay(width, height);
    const again = moving || this.lights;
    this.last = again ? now : 0;
    if (again) {
      this.draw();
    }
  };
  /* a step toward where it is to be looked at from, how far it is unfolded and how much is lit; whether it still moves */
  private move(seconds: number): boolean {
    const by = 1 - Math.exp(-seconds * 4.2);
    const near = (is: number, to: number): number => (Math.abs(to - is) < 1e-3 ? to : is + (to - is) * by);
    const { is, to } = this;
    this.is = {
      x: near(is.x, to.x),
      y: near(is.y, to.y),
      yaw: near(is.yaw, to.yaw),
      pitch: near(is.pitch, to.pitch),
      distance: near(is.distance, to.distance),
      relief: to.relief,
    };
    const rise = to.relief ? 1 : 0;
    this.risen = Math.max(0, Math.min(1, this.risen + Math.sign(rise - this.risen) * (seconds / 2.6)));
    const lit = this.lights ? 1 : 0;
    this.lit = Math.abs(lit - this.lit) < 0.01 ? lit : this.lit + (lit - this.lit) * (1 - Math.exp(-seconds * 3));
    return (
      this.risen !== rise ||
      this.lit !== lit ||
      (['x', 'y', 'yaw', 'pitch', 'distance'] as const).some(name => this.is[name] !== to[name])
    );
  }
  /* every point of the ground at its height, where that changed */
  private rise(): void {
    const { ground } = this;
    if (!ground || this.shaped === this.risen) {
      return;
    }
    this.shaped = this.risen;
    const at = this.shape.getAttribute('position');
    for (let cell = 0; cell < COLS * ROWS; cell++) {
      const [x, y] = [(cell % COLS) * STEP, Math.floor(cell / COLS) * STEP];
      at.setY(cell, (nth(ground.meters, cell) / ground.unit) * RAISED * this.riseAt(x, y));
    }
    at.needsUpdate = true;
    this.shape.computeBoundingSphere();
    this.layer?.rise(spot => this.liftAt(spot));
  }
  private look(width: number, height: number): void {
    this.renderer.setSize(width, height, false);
    const { x, y, yaw, pitch, distance } = this.is;
    const [cx, cz] = [x - WIDTH / 2, y - TALL / 2];
    this.camera.aspect = width / height;
    /* from close by the view turns round the ground where it is looked at, so that a mountain is not looked through */
    const lift = distance < CLOSE ? this.liftAt([x, y]) * (1 - distance / CLOSE) : 0;
    this.camera.position.set(
      cx + Math.sin(yaw) * Math.cos(pitch) * distance,
      lift + Math.sin(pitch) * distance,
      cz + Math.cos(yaw) * Math.cos(pitch) * distance,
    );
    this.camera.lookAt(cx, lift, cz);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }
  /* what stands on the map, put where it is now */
  private lay(width: number, height: number): void {
    for (const mark of this.marks?.querySelectorAll<HTMLElement>('[data-x]') ?? []) {
      const at = this.placeOf([Number(mark.dataset.x), Number(mark.dataset.y)], Number(mark.dataset.up ?? 0));
      /* a mark that says from how near it shows, as the name of a street, is left out from farther away */
      const near = mark.dataset.near ? this.is.distance <= Number(mark.dataset.near) : true;
      mark.style.display = at && near ? '' : 'none';
      if (at) {
        mark.style.transform = `translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px)`;
      }
    }
    this.lines.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const paths = [...this.lines.querySelectorAll('path')];
    this.drawn.forEach((line, index) => {
      let path = paths[index];
      if (!path) {
        path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        this.lines.append(path);
      }
      const long = line.points.length;
      const d = line.points
        .flatMap((point, at) => {
          /* through the air it goes up, over and down again */
          const up = line.flies ? Math.sin((Math.PI * at) / Math.max(1, long - 1)) ** 0.5 * 46 : 1.5;
          const on = this.placeOf(point, up);
          return on ? [`${on[0].toFixed(1)} ${on[1].toFixed(1)}`] : [];
        })
        .join('L');
      path.setAttribute('d', d ? 'M' + d : '');
      path.setAttribute('stroke', line.colour);
      path.setAttribute('class', (line.picked ? 'picked' : '') + (line.dashed ? ' dashed' : ''));
      path.dataset.id = line.id;
    });
    paths.slice(this.drawn.length).forEach(path => {
      path.remove();
    });
  }

  /* ---- the pointer ---- */

  private readonly noMenu = (event: Event): void => {
    event.preventDefault();
  };
  private readonly left = (): void => {
    this.asks.over(undefined);
  };
  private readonly hovered = (event: PointerEvent): void => {
    if (!this.held) {
      this.asks.over(this.spotAt(event.clientX, event.clientY));
    }
  };
  private readonly wheeled = (event: WheelEvent): void => {
    event.preventDefault();
    this.land();
    const turn = wheelTurn(event);
    if (turn.does === 'move') {
      this.pan(this.to, turn.dx, turn.dy);
    } else {
      const distance = Math.max(36, Math.min(7000, this.to.distance / turn.factor));
      /* toward the place under the pointer, so that it stays there */
      const under = this.spotAt(event.clientX, event.clientY);
      const part = 1 - distance / this.to.distance;
      const [x, y] = under
        ? [this.to.x + (under[0] - this.to.x) * part, this.to.y + (under[1] - this.to.y) * part]
        : [this.to.x, this.to.y];
      this.is = this.to = { ...this.to, distance, x, y };
    }
    this.asks.looked();
    this.draw();
  };
  /* moves the map under the pointer by so many points of the page */
  private pan(from: Looked, dx: number, dy: number): void {
    const each = (2 * from.distance * Math.tan(((VIEW / 2) * Math.PI) / 180)) / Math.max(1, this.host.clientHeight);
    const [across, along] = [-dx * each, (-dy * each) / Math.max(0.3, Math.sin(from.pitch))];
    const x = from.x + Math.cos(from.yaw) * across + Math.sin(from.yaw) * along;
    const y = from.y - Math.sin(from.yaw) * across + Math.cos(from.yaw) * along;
    this.is = this.to = { ...from, x: Math.max(0, Math.min(WIDTH, x)), y: Math.max(0, Math.min(TALL, y)) };
  }
  private readonly pressed = (event: PointerEvent): void => {
    if (this.held) {
      return;
    }
    event.preventDefault();
    this.land();
    this.canvas.setPointerCapture(event.pointerId);
    this.held = {
      x: event.clientX,
      y: event.clientY,
      moves: movesFromAnywhere(event, spaceHeld()),
      moved: false,
      from: this.to,
    };
    this.canvas.addEventListener('pointermove', this.dragged);
    this.canvas.addEventListener('pointerup', this.dropped);
    this.canvas.addEventListener('pointercancel', this.dropped);
  };
  private readonly dragged = (event: PointerEvent): void => {
    const { held } = this;
    if (!held) {
      return;
    }
    const [dx, dy] = [event.clientX - held.x, event.clientY - held.y];
    held.moved ||= Math.hypot(dx, dy) > 4;
    if (!held.moved) {
      return;
    }
    if (held.moves) {
      this.pan(held.from, dx, dy);
      this.asks.looked();
      this.draw();
    } else if (event.buttons & 1) {
      const box = this.host.getBoundingClientRect();
      this.band.hidden = false;
      this.band.style.left = `${Math.min(held.x, event.clientX) - box.left}px`;
      this.band.style.top = `${Math.min(held.y, event.clientY) - box.top}px`;
      this.band.style.width = `${Math.abs(dx)}px`;
      this.band.style.height = `${Math.abs(dy)}px`;
    }
  };
  private readonly dropped = (event: PointerEvent): void => {
    const { held } = this;
    this.held = undefined;
    this.band.hidden = true;
    this.canvas.removeEventListener('pointermove', this.dragged);
    this.canvas.removeEventListener('pointerup', this.dropped);
    this.canvas.removeEventListener('pointercancel', this.dropped);
    if (!held || held.moves || event.button !== 0) {
      return;
    }
    if (held.moved) {
      const [left, right] = [Math.min(held.x, event.clientX), Math.max(held.x, event.clientX)];
      const [top, bottom] = [Math.min(held.y, event.clientY), Math.max(held.y, event.clientY)];
      this.asks.framed(left, top, right, bottom, addsToSelection(event));
      return;
    }
    const spot = this.spotAt(event.clientX, event.clientY);
    if (spot) {
      this.asks.clicked(spot, event);
    }
  };
}
