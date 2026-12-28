/* The cube in 3D. Its 26 pieces are always put where the player says they are: a layer that turns is turned as one about
   its own axis by the angle it has now, from places that are exact, so nothing adds up to a small error over many turns.
   It can be looked at from any side, opened up into its net or laid out as a graph, and a layer follows the pointer that
   drags it. */
import { nth } from '../../../../../core/platform/present';
import type { Three, ThreeKit } from '../../../../libraries/library-scene/0.0.1/client/public';
import { type Cube, dot, PLACES } from '../model/cube';
import { whereIs } from '../model/pieces';
import { type Axis, letterFor, turnBy } from '../model/turns';
import { STICKERS } from './colours';
import { GraphView, type Room, roomIn } from './graph';
import { NetView } from './net';
import { eased, type Player } from './player';
import { bodyShape, roomOf, shadowOf, stickerShape } from './shapes';

export interface StageAsks {
  readonly player: Player;
  /** Whether a person may turn the layers now. */
  readonly free: () => boolean;
  /** A layer was turned by hand and let go. */
  readonly turned: (turn: string) => void;
  /** Another frame was drawn, or a turn began or ended. */
  readonly went: () => void;
  readonly clicked: (sticker: number | undefined) => void;
}
/** What a person looks at: the cube, its six faces side by side, or the graph of its layers. */
export type Sight = 'cube' | 'net' | 'graph';
export interface Looked {
  readonly yaw: number;
  readonly pitch: number;
  readonly distance: number;
}
interface Drag {
  readonly x: number;
  readonly y: number;
  readonly sticker: number | undefined;
  readonly orbit: boolean;
  readonly yaw: number;
  readonly pitch: number;
  turn?: { axis: Axis; layer: number; along: readonly [number, number]; px: number; angle: number };
}
interface Bit {
  readonly mesh: Three.Mesh;
  readonly speed: Three.Vector3;
  readonly spin: Three.Vector3;
}
const HOME: Looked = { yaw: 0.62, pitch: 0.5, distance: 13.2 };
const QUARTER = Math.PI / 2;
const BREATH = 1.5;
const BREATHES = BREATH * 4;
const AXES: readonly Axis[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

const toward = ({ is, to }: { readonly is: number; readonly to: number }, step: number): number =>
  to > is ? Math.min(to, is + step) : Math.max(to, is - step);

export class Stage {
  readonly canvas: HTMLCanvasElement;
  private readonly kit: ThreeKit;
  private readonly host: HTMLElement;
  private readonly asks: StageAsks;
  private readonly renderer: Three.WebGLRenderer;
  private readonly scene: Three.Scene;
  private readonly camera: Three.PerspectiveCamera;
  private readonly whole: Three.Group;
  private readonly layer: Three.Group;
  private readonly net: NetView;
  private readonly graph: GraphView;
  private readonly shadow: Three.Mesh;
  private readonly bodies: Array<{ at: Axis; group: Three.Group; body: Three.MeshPhysicalMaterial }> = [];
  private readonly stickers: Three.MeshPhysicalMaterial[] = [];
  private readonly meshes: Three.Mesh[] = [];
  private readonly watching: ResizeObserver;
  private looks: Looked = HOME;
  private drag: Drag | undefined;
  private asked = 0;
  private last = 0;
  private marked: readonly string[] = [];
  private markedAt = 0;
  private open = { is: 0, to: 0 };
  private laid = { is: 0, to: 0 };
  private room: Room = roomIn(600, 600);
  private cheer = 0;
  private bits: Bit[] = [];
  private time = 0;

  constructor(host: HTMLElement, kit: ThreeKit, asks: StageAsks, looked?: Looked) {
    const { THREE } = kit;
    this.kit = kit;
    this.host = host;
    this.asks = asks;
    this.looks = looked ?? HOME;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, globalThis.devicePixelRatio || 1));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'games-rubics-canvas';
    host.append(this.canvas);
    this.scene = new THREE.Scene();
    this.scene.environment = roomOf(THREE, this.renderer);
    this.camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(4, 7, 6);
    this.whole = new THREE.Group();
    this.layer = new THREE.Group();
    this.net = new NetView(THREE, () => this.plastic(0xffffff, 0.3));
    this.shadow = shadowOf(THREE);
    this.whole.add(this.layer);
    this.scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x30343c, 0.7), this.whole, this.net.group, this.shadow);
    this.makePieces();
    this.graph = new GraphView(host, {
      free: () => asks.free(),
      hold: (axis, layer, angle) => {
        this.asks.player.hold(axis, [layer], angle);
        this.draw();
      },
      let: (axis, layer, angle) => {
        this.letGo(axis, layer, angle);
      },
      clicked: asks.clicked,
    });
    this.watching = new ResizeObserver(() => {
      this.draw();
    });
    this.watching.observe(host);
    this.canvas.addEventListener('pointerdown', this.pressed);
    this.canvas.addEventListener('pointermove', this.hovered);
    this.canvas.addEventListener('wheel', this.wheeled, { passive: false });
    this.canvas.addEventListener('contextmenu', this.noMenu);
    this.draw();
  }

  /* ---- what it is made of ---- */

  private plastic(colour: string | number, rough: number): Three.MeshPhysicalMaterial {
    return new this.kit.THREE.MeshPhysicalMaterial({
      color: colour,
      roughness: rough,
      clearcoat: 0.6,
      clearcoatRoughness: 0.25,
      envMapIntensity: 0.85,
    });
  }
  private makePieces(): void {
    const { THREE } = this.kit;
    const [body, sticker] = [bodyShape(THREE), stickerShape(THREE)];
    const groups = new Map<string, Three.Group>();
    PLACES.forEach((place, index) => {
      const key = place.at.join();
      let group = groups.get(key);
      if (!group) {
        const material = this.plastic(0x141518, 0.42);
        const mesh = new THREE.Mesh(body, material);
        mesh.userData.at = place.at;
        group = new THREE.Group();
        group.position.set(...place.at);
        group.add(mesh);
        groups.set(key, group);
        this.whole.add(group);
        this.bodies.push({ at: place.at, group, body: material });
      }
      const material = this.plastic(0xffffff, 0.3);
      const mesh = new THREE.Mesh(sticker, material);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...place.out));
      mesh.position.set(...place.out).multiplyScalar(0.487);
      mesh.userData.sticker = index;
      group.add(mesh);
      this.stickers.push(material);
      this.meshes.push(mesh);
    });
  }

  /* ---- what it is asked ---- */

  /** Lights up some pieces, wherever they are and go. */
  mark(pieces: readonly string[]): void {
    if (pieces.join() !== this.marked.join()) {
      this.marked = pieces;
      this.markedAt = this.time;
      this.draw();
    }
  }
  /** Shows the cube as itself, opened up into its net, or as a graph; it goes from the one to the other. */
  show(sight: Sight): void {
    this.open.to = sight === 'net' ? 1 : 0;
    this.laid.to = sight === 'graph' ? 1 : 0;
    this.draw();
  }
  /** The cube is solved: it goes round once, and colors fly. */
  celebrate(): void {
    const { THREE } = this.kit;
    this.cheer = 1;
    const shape = new THREE.PlaneGeometry(0.16, 0.16);
    const letters = Object.values(STICKERS);
    this.bits = Array.from({ length: 150 }, (_, at) => {
      const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color: nth(letters, at % 6), side: THREE.DoubleSide }));
      const round = at * 2.399;
      mesh.position.set(Math.cos(round) * 1.4, 1.2, Math.sin(round) * 1.4);
      this.scene.add(mesh);
      const out = 1.2 + (at % 7) * 0.42;
      return {
        mesh,
        speed: new THREE.Vector3(Math.cos(round) * out, 3.6 + (at % 11) * 0.36, Math.sin(round) * out),
        spin: new THREE.Vector3((at % 5) + 2, (at % 3) + 1, (at % 4) + 1),
      };
    });
    this.draw();
  }
  looked(): Looked {
    return this.looks;
  }
  home(): void {
    this.looks = HOME;
    this.draw();
  }
  dispose(): void {
    cancelAnimationFrame(this.asked);
    this.asked = -1;
    this.watching.disconnect();
    this.graph.dispose();
    this.renderer.dispose();
    this.canvas.remove();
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
    const seconds = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.time += seconds;
    /* it goes from one sight to another between two turns: the one that is being made is finished first, and the next ones wait */
    const { player } = this.asks;
    player.resting = this.changing;
    const moved = player.tick(seconds);
    if (!player.moving) {
      this.open.is = toward(this.open, seconds / 1.6);
      this.laid.is = toward(this.laid, seconds / 1.7);
    }
    const flying = this.flyBy(seconds);
    this.place(player.cube);
    this.look();
    this.renderer.render(this.scene, this.camera);
    this.lay();
    if (moved) {
      this.asks.went();
    }
    const again = player.busy || this.changing || flying || this.breathes;
    this.last = again ? now : 0;
    if (again) {
      this.draw();
    }
  };
  /* what is marked breathes for a moment, and then stays lit */
  private get breathes(): boolean {
    return this.marked.length > 0 && this.time - this.markedAt < BREATHES;
  }
  private get changing(): boolean {
    return this.open.is !== this.open.to || this.laid.is !== this.laid.to;
  }
  private flyBy(seconds: number): boolean {
    if (this.cheer > 0) {
      this.cheer = Math.max(0, this.cheer - seconds / 1.8);
    }
    for (const { mesh, speed, spin } of this.bits) {
      speed.y -= 6.5 * seconds;
      mesh.position.addScaledVector(speed, seconds);
      mesh.rotation.x += spin.x * seconds;
      mesh.rotation.y += spin.y * seconds;
      mesh.rotation.z += spin.z * seconds;
    }
    this.bits = this.bits.filter(({ mesh }) => {
      if (mesh.position.y > -6) {
        return true;
      }
      this.scene.remove(mesh);
      return false;
    });
    return this.cheer > 0 || this.bits.length > 0;
  }
  /* every piece at its own place, and those of a layer that turns turned with it */
  private place(cube: Cube): void {
    const { moving } = this.asks.player;
    const opened = this.open.is > 0;
    const smooth = eased(this.open.is);
    this.whole.visible = !opened;
    this.net.group.visible = opened;
    this.shadow.visible = this.open.is < 0.5 && this.laid.is < 0.1;
    if (opened) {
      this.net.place(cube, smooth, moving);
      return;
    }
    this.layer.quaternion.identity();
    if (moving) {
      this.layer.quaternion.setFromAxisAngle(new this.kit.THREE.Vector3(...moving.axis), -moving.angle * QUARTER);
    }
    const breath = this.breathes ? 0.5 - 0.5 * Math.cos(((this.time - this.markedAt) / BREATH) * 2 * Math.PI) : 0;
    const lights = new Set(this.marked.flatMap(piece => whereIs(cube, piece).map(one => nth(PLACES, one).at.join())));
    for (const { at, group, body } of this.bodies) {
      const turns = !!moving && moving.layers.includes(dot(at, moving.axis));
      const parent = turns ? this.layer : this.whole;
      if (group.parent !== parent) {
        parent.add(group);
      }
      const lit = lights.has(at.join());
      body.emissive.set(lit ? 0x3574f0 : 0x000000);
      body.emissiveIntensity = lit ? 0.7 + 1.1 * breath : 0;
    }
    this.stickers.forEach((material, index) => {
      material.color.set(STICKERS[nth(cube, index)] ?? '#777');
    });
    const spin = 1 - this.cheer;
    this.whole.rotation.y = this.cheer > 0 ? spin * spin * (3 - 2 * spin) * Math.PI * 2 : 0;
    this.whole.position.y = this.cheer > 0 ? Math.sin(spin * Math.PI) * 0.5 : 0;
  }
  private look(): void {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) {
      return;
    }
    this.renderer.setSize(width, height, false);
    const { yaw, pitch, distance } = this.looks;
    const open = eased(this.open.is);
    const [y, p] = [yaw * (1 - open), pitch * (1 - open)];
    this.camera.aspect = width / height;
    const narrow = Math.max(1, 1.02 / this.camera.aspect);
    const far = distance * narrow * (1 - open) + 25 * Math.max(1, 1.32 / this.camera.aspect) * open;
    this.camera.position.set(Math.sin(y) * Math.cos(p) * far, Math.sin(p) * far, Math.cos(y) * Math.cos(p) * far);
    this.camera.lookAt(0, -0.12 * (1 - open), 0);
    this.room = roomIn(width, height);
    const laid = eased(Math.min(1, this.laid.is * 1.6));
    if (laid) {
      /* beside the graph it is small: a part of a picture that is as much larger as the cube is smaller */
      const { cube, small } = this.room;
      const size = 1 + (small - 1) * laid;
      const [x, y] = [width / 2 + (cube[0] - width / 2) * laid, height / 2 + (cube[1] - height / 2) * laid];
      this.camera.setViewOffset(width * size, height * size, (width * size) / 2 - x, (height * size) / 2 - y, width, height);
    } else {
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  /* the graph over it, whose stickers come from where they are on the cube */
  private lay(): void {
    const { player } = this.asks;
    const at = new this.kit.THREE.Vector3();
    const { clientWidth: width, clientHeight: height } = this.host;
    this.graph.draw({
      cube: player.cube,
      moving: player.moving,
      lit: new Set(this.laid.is > 0 ? this.marked.flatMap(piece => whereIs(player.cube, piece)) : []),
      share: this.laid.is,
      cheer: this.cheer,
      room: this.room,
      from: sticker => {
        const mesh = this.net.group.visible ? this.net.meshOf(sticker) : nth(this.meshes, sticker);
        mesh.getWorldPosition(at).project(this.camera);
        return [((at.x + 1) * width) / 2, ((1 - at.y) * height) / 2];
      },
    });
  }

  /* ---- the pointer ---- */

  private readonly noMenu = (event: Event): void => {
    event.preventDefault();
  };
  private readonly wheeled = (event: WheelEvent): void => {
    event.preventDefault();
    const distance = this.looks.distance * Math.exp(event.deltaY * 0.0008);
    this.looks = { ...this.looks, distance: Math.max(8, Math.min(32, distance)) };
    this.draw();
  };
  private hit(event: PointerEvent): number | undefined {
    if (this.open.is > 0) {
      return undefined;
    }
    const { THREE } = this.kit;
    const box = this.canvas.getBoundingClientRect();
    const at = new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(at, this.camera);
    /* the whole side of a piece takes the pointer, not its sticker alone */
    const [found] = ray.intersectObjects(this.bodies.map(one => nth(one.group.children, 0)), false);
    const place = found?.object.userData.at as Axis | undefined;
    const point = found?.point;
    if (!place || !point) {
      return undefined;
    }
    const sides = [point.x, point.y, point.z];
    const side = sides.map(Math.abs).indexOf(Math.max(...sides.map(Math.abs)));
    const out = nth(AXES, side).map(one => one * Math.sign(nth(sides, side)) || 0);
    const index = PLACES.findIndex(one => one.at.join() === place.join() && one.out.join() === out.join());
    return index < 0 ? undefined : index;
  }
  private readonly hovered = (event: PointerEvent): void => {
    if (!this.drag) {
      this.canvas.style.cursor = this.asks.free() && this.hit(event) !== undefined ? 'grab' : 'move';
    }
  };
  private readonly pressed = (event: PointerEvent): void => {
    if (this.drag) {
      return;
    }
    event.preventDefault();
    const sticker = event.button === 0 ? this.hit(event) : undefined;
    this.canvas.setPointerCapture(event.pointerId);
    this.drag = {
      x: event.clientX,
      y: event.clientY,
      sticker,
      orbit: sticker === undefined || !this.asks.free(),
      yaw: this.looks.yaw,
      pitch: this.looks.pitch,
    };
    this.canvas.style.cursor = 'grabbing';
    this.canvas.addEventListener('pointermove', this.dragged);
    this.canvas.addEventListener('pointerup', this.dropped);
    this.canvas.addEventListener('pointercancel', this.dropped);
  };
  private readonly dragged = (event: PointerEvent): void => {
    const { drag } = this;
    if (!drag) {
      return;
    }
    const [dx, dy] = [event.clientX - drag.x, event.clientY - drag.y];
    if (drag.orbit) {
      this.looks = {
        ...this.looks,
        yaw: drag.yaw - dx * 0.008,
        pitch: Math.max(-1.45, Math.min(1.45, drag.pitch + dy * 0.008)),
      };
      this.draw();
      return;
    }
    if (!drag.turn && Math.hypot(dx, dy) > 7 && drag.sticker !== undefined) {
      drag.turn = this.turnFor(drag.sticker, dx, dy);
    }
    if (drag.turn) {
      const { along, px, axis, layer } = drag.turn;
      drag.turn.angle = (dx * along[0] + dy * along[1]) / px;
      this.asks.player.hold(axis, [layer], drag.turn.angle);
      this.draw();
    }
  };
  /* a layer that was held falls into the nearest quarter, and that is a turn */
  private letGo(axis: Axis, layer: number, angle: number): void {
    const quarters = Math.round(angle);
    const { letter, sign } = letterFor(axis, layer);
    const turn = turnBy(letter, quarters * sign);
    this.asks.player.letGo(turn, quarters);
    if (turn) {
      this.asks.turned(turn);
    }
    this.draw();
  }
  /* which layer a drag over a sticker turns: of the two it is in that go along its side, the one that moves on the
     screen the way the pointer goes */
  private turnFor(sticker: number, dx: number, dy: number): NonNullable<Drag['turn']> {
    const { THREE } = this.kit;
    const { at, out } = nth(PLACES, sticker);
    const from = new THREE.Vector3(...at).addScaledVector(new THREE.Vector3(...out), 0.5);
    const screen = (point: Three.Vector3): readonly [number, number] => {
      const seen = point.clone().project(this.camera);
      return [(seen.x * this.canvas.clientWidth) / 2, (-seen.y * this.canvas.clientHeight) / 2];
    };
    const start = screen(from);
    const ways = AXES.filter(axis => dot(axis, out) === 0).map(axis => {
      /* clockwise as seen from the outside is against the way angles are counted */
      const way = new THREE.Vector3(...out).cross(new THREE.Vector3(...axis));
      const end = screen(from.clone().addScaledVector(way, 0.5));
      const [x, y] = [(end[0] - start[0]) * 2, (end[1] - start[1]) * 2];
      const long = Math.hypot(x, y) || 1;
      const along = [x / long, y / long] as const;
      /* a quarter is as far as the side of the cube is from its middle, and half as far again */
      return { axis, layer: dot(at, axis), along, px: Math.max(40, long * 1.5 * QUARTER), angle: 0 };
    });
    const fit = (way: (typeof ways)[number]): number => Math.abs(dx * way.along[0] + dy * way.along[1]);
    return nth(ways.sort((a, b) => fit(b) - fit(a)), 0);
  }
  private readonly dropped = (): void => {
    const { drag } = this;
    this.drag = undefined;
    this.canvas.removeEventListener('pointermove', this.dragged);
    this.canvas.removeEventListener('pointerup', this.dropped);
    this.canvas.removeEventListener('pointercancel', this.dropped);
    this.canvas.style.cursor = 'grab';
    if (drag?.turn) {
      this.letGo(drag.turn.axis, drag.turn.layer, drag.turn.angle);
    } else if (drag && !drag.orbit) {
      this.asks.clicked(drag.sticker);
    }
  };
}
