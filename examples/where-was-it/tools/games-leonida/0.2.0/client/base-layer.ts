/* The base map in 3D, over the ground: the water, the beaches and the marshes as flats, the roads and rails as lines and
   the buildings as blocks. Everything follows the ground as it unfolds, and nothing of it can be changed here. */
import { nth } from '../../../../../core/platform/present';
import type { Three, ThreeKit } from '../../../../libraries/library-scene/0.0.1/client/public';
import { TALL, WIDTH } from '../document';
import type { Base } from '../model/base';
import type { Spot } from '../model/shapes';
import { BLOCK, FLATS, RAILS, type Rgb, ROADS, TARMAC } from './colours';

/** How much higher a building is drawn than it is, so that a town shows from afar. */
const STANDS = 1.5;
/* how wide a road of each size is, in metres */
const WIDE = [20, 13, 8.5, 5] as const;
/* the same number between 0 and 1 for the same place */
const chance = (x: number, y: number): number => {
  const wild = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return wild - Math.floor(wild);
};
/* a color as a mesh keeps it for each point */
const shade = (colour: Rgb): [number, number, number] => [
  (colour[0] / 255) ** 2.2,
  (colour[1] / 255) ** 2.2,
  (colour[2] / 255) ** 2.2,
];
/* what is drawn of one kind: where each of its points is on the sketch, and how far above the ground */
interface Drawn {
  readonly shape: Three.BufferGeometry;
  readonly on: Float32Array;
  readonly above: Float32Array;
}
const areaOf = (points: readonly number[]): number => {
  let twice = 0;
  for (let at = 0; at < points.length; at += 2) {
    const next = (at + 2) % points.length;
    twice += nth(points, at) * nth(points, next + 1) - nth(points, next) * nth(points, at + 1);
  }
  return twice / 2;
};

/** The base map of one stage. */
export class BaseLayer {
  readonly group: Three.Group;
  private readonly kit: ThreeKit;
  private readonly drawn: Drawn[] = [];
  private readonly made: Array<{ dispose: () => void }> = [];

  constructor(kit: ThreeKit, base: Base, unit: number) {
    const { THREE } = kit;
    this.kit = kit;
    this.group = new THREE.Group();
    this.flats(base.isles, FLATS.isle, 0.05, 1);
    this.flats(base.marsh, FLATS.marsh, 0.08, 2);
    this.flats(base.sand, FLATS.sand, 0.1, 3);
    this.flats(base.water, FLATS.water, 0.14, 4);
    this.lines(
      base.rails.map(points => ({ points })),
      RAILS,
      0.3,
    );
    for (const size of [3, 2, 1, 0] as const) {
      const roads = base.roads.filter(road => road.size === size);
      this.bands(roads, nth(TARMAC, size), nth(WIDE, size) / unit / 2, 0.2 + (3 - size) * 0.02);
      this.lines(roads, nth(ROADS, size), 0.32 + (3 - size) * 0.04);
    }
    this.blocks(base, unit);
  }

  /** Puts every point at the height of the ground under it. */
  rise(lift: (spot: Spot) => number): void {
    for (const { shape, on, above } of this.drawn) {
      const at = shape.getAttribute('position');
      for (let point = 0; point < above.length; point++) {
        at.setY(point, lift([nth(on, point * 2), nth(on, point * 2 + 1)]) + nth(above, point));
      }
      at.needsUpdate = true;
      shape.computeBoundingSphere();
    }
  }
  dispose(): void {
    this.group.removeFromParent();
    for (const one of this.made) {
      one.dispose();
    }
  }

  private keep(positions: number[], on: number[], above: number[]): Three.BufferGeometry {
    const { THREE } = this.kit;
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
    this.drawn.push({ shape, on: new Float32Array(on), above: new Float32Array(above) });
    this.made.push(shape);
    return shape;
  }
  /* the points of a ring as a flat of triangles; nothing where it has no room */
  private triangles(points: readonly number[]): number[][] {
    const { THREE } = this.kit;
    const long =
      points.length -
      (points[0] === nth(points, points.length - 2) && points[1] === nth(points, points.length - 1) ? 2 : 0);
    const ring: Three.Vector2[] = [];
    for (let at = 0; at < long; at += 2) {
      ring.push(new THREE.Vector2(nth(points, at), nth(points, at + 1)));
    }
    return ring.length < 3 ? [] : THREE.ShapeUtils.triangulateShape(ring, []);
  }
  private flats(rings: readonly number[][], colour: Rgb, up: number, order: number): void {
    const { THREE } = this.kit;
    const [positions, on, above]: [number[], number[], number[]] = [[], [], []];
    for (const points of rings) {
      for (const corners of this.triangles(points)) {
        for (const corner of corners) {
          const [x, y] = [nth(points, corner * 2), nth(points, corner * 2 + 1)];
          positions.push(x - WIDTH / 2, up, y - TALL / 2);
          on.push(x, y);
          above.push(up);
        }
      }
    }
    const look = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colour[0] / 255, colour[1] / 255, colour[2] / 255),
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -order,
      polygonOffsetUnits: -order,
    });
    const flat = new THREE.Mesh(this.keep(positions, on, above), look);
    flat.renderOrder = order;
    this.made.push(look);
    this.group.add(flat);
  }
  private lines(lines: ReadonlyArray<{ readonly points: number[] }>, colour: Rgb, up: number): void {
    const { THREE } = this.kit;
    const [positions, on, above]: [number[], number[], number[]] = [[], [], []];
    for (const { points } of lines) {
      for (let at = 2; at < points.length; at += 2) {
        for (const end of [at - 2, at]) {
          const [x, y] = [nth(points, end), nth(points, end + 1)];
          positions.push(x - WIDTH / 2, up, y - TALL / 2);
          on.push(x, y);
          above.push(up);
        }
      }
    }
    const look = new THREE.LineBasicMaterial({
      color: new THREE.Color(colour[0] / 255, colour[1] / 255, colour[2] / 255),
    });
    const drawn = new THREE.LineSegments(this.keep(positions, on, above), look);
    drawn.renderOrder = 6;
    this.made.push(look);
    this.group.add(drawn);
  }
  /* a road as a band as wide as it is, which is what shows from close by; the lines show it from afar */
  private bands(roads: ReadonlyArray<{ readonly points: number[] }>, colour: Rgb, half: number, up: number): void {
    const { THREE } = this.kit;
    const [positions, on, above]: [number[], number[], number[]] = [[], [], []];
    const put = (x: number, y: number): void => {
      positions.push(x - WIDTH / 2, up, y - TALL / 2);
      on.push(x, y);
      above.push(up);
    };
    for (const { points } of roads) {
      for (let at = 2; at < points.length; at += 2) {
        const [ax, ay, bx, by] = [nth(points, at - 2), nth(points, at - 1), nth(points, at), nth(points, at + 1)];
        const long = Math.hypot(bx - ax, by - ay);
        if (long > 0) {
          /* a little longer than the piece, so that a bend shows no gap */
          const [dx, dy] = [((bx - ax) / long) * half, ((by - ay) / long) * half];
          const [sx, sy, ex, ey] = [ax - dx * 0.5, ay - dy * 0.5, bx + dx * 0.5, by + dy * 0.5];
          put(sx - dy, sy + dx);
          put(ex - dy, ey + dx);
          put(ex + dy, ey - dx);
          put(sx - dy, sy + dx);
          put(ex + dy, ey - dx);
          put(sx + dy, sy - dx);
        }
      }
    }
    const look = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colour[0] / 255, colour[1] / 255, colour[2] / 255),
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    });
    const band = new THREE.Mesh(this.keep(positions, on, above), look);
    band.renderOrder = 5;
    this.made.push(look);
    this.group.add(band);
  }
  /* the windows of a wall at night: eight by eight of them, some lit, which a wall repeats for every floor */
  private windows(): Three.Texture {
    const { THREE } = this.kit;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const pen = canvas.getContext('2d');
    if (pen) {
      pen.fillStyle = BLOCK.wall;
      pen.fillRect(0, 0, 256, 256);
      for (let cell = 0; cell < 64; cell++) {
        const [col, row] = [cell % 8, Math.floor(cell / 8)];
        const wild = chance(col * 3.1 + 1, row * 7.3 + 2);
        pen.fillStyle = wild < 0.62 ? BLOCK.dark : nth(BLOCK.lights, Math.floor(wild * 97) % BLOCK.lights.length);
        pen.fillRect(col * 32 + 7, row * 32 + 8, 18, 15);
      }
    }
    const made = new THREE.CanvasTexture(canvas);
    made.wrapS = made.wrapT = THREE.RepeatWrapping;
    made.colorSpace = THREE.SRGBColorSpace;
    made.anisotropy = 8;
    this.made.push(made);
    return made;
  }
  /* how high a building is, in metres: what was counted, or guessed where nobody did. Most are low; in the middle of a
     town some of middling size are towers, and a very large one is a hall */
  private static metersOf(floors: number | undefined, ground: number, wild: number, town: number): number {
    if (floors) {
      return floors * 3.4;
    }
    const low = 5 + wild * 9;
    const tower = ground > 250 && ground < 3600 && chance(wild * 91, ground) > 0.93 - town * 0.5;
    return tower ? 28 + chance(ground, wild * 17) * (40 + town * 110) : ground > 5000 ? Math.min(low, 11) : low;
  }
  /* every building as a block: its roof, and a wall with windows for each side */
  private blocks(base: Base, unit: number): void {
    const { THREE } = this.kit;
    const [positions, on, above, colours, places]: [number[], number[], number[], number[], number[]] = [
      [],
      [],
      [],
      [],
      [],
    ];
    const [tops, topOn, topAbove, topColours]: [number[], number[], number[], number[]] = [[], [], [], []];
    const towns = base.named.filter(one => one.kind === 'town').map(one => one.at);
    for (const { points, floors } of base.blocks) {
      const count = points.length / 2;
      let [mx, my] = [0, 0];
      for (let at = 0; at < points.length; at += 2) {
        mx += nth(points, at) / count;
        my += nth(points, at + 1) / count;
      }
      const ground = Math.abs(areaOf(points)) * unit * unit;
      const wild = chance(mx, my);
      /* how much in the middle of a town it stands: 1 there, 0 from two kilometres on */
      const near = Math.min(...towns.map(([x, y]) => Math.hypot(x - mx, y - my) * unit), 9000);
      const meters = BaseLayer.metersOf(floors, ground, wild, Math.max(0, 1 - near / 2000));
      const high = (meters / unit) * STANDS;
      const roof = nth(BLOCK.roofs, Math.floor(wild * BLOCK.roofs.length));
      for (const corners of this.triangles(points)) {
        for (const corner of corners) {
          tops.push(nth(points, corner * 2) - WIDTH / 2, high, nth(points, corner * 2 + 1) - TALL / 2);
          topOn.push(mx, my);
          topAbove.push(high);
          topColours.push(...shade(roof));
        }
      }
      let along = wild * 8;
      for (let at = 0; at + 2 < points.length; at += 2) {
        const [ax, ay, bx, by] = [nth(points, at), nth(points, at + 1), nth(points, at + 2), nth(points, at + 3)];
        const long = Math.hypot(bx - ax, by - ay) || 1;
        /* a wall that faces the last light of the evening is a little lighter */
        const lit = 0.62 + 0.38 * Math.abs(((by - ay) / long) * 0.6 + ((bx - ax) / long) * 0.8);
        /* a window is three and a half metres wide and a floor 3.4 high; the picture holds eight of each */
        const [from, to, floorsUp] = [along / 8, (along + (long * unit) / 3.5) / 8, meters / 3.4 / 8];
        along += Math.ceil((long * unit) / 3.5);
        for (const [x, y, up, u, v] of [
          [ax, ay, 0.2, from, 0],
          [bx, by, 0.2, to, 0],
          [bx, by, high, to, floorsUp],
          [ax, ay, 0.2, from, 0],
          [bx, by, high, to, floorsUp],
          [ax, ay, high, from, floorsUp],
        ] as const) {
          positions.push(x - WIDTH / 2, up, y - TALL / 2);
          on.push(mx, my);
          above.push(up);
          colours.push(lit, lit, lit);
          places.push(u, v);
        }
      }
    }
    const walls = this.keep(positions, on, above);
    walls.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colours), 3));
    walls.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(places), 2));
    const roofs = this.keep(tops, topOn, topAbove);
    roofs.setAttribute('color', new THREE.BufferAttribute(new Float32Array(topColours), 3));
    for (const [shape, look] of [
      [walls, new THREE.MeshBasicMaterial({ vertexColors: true, map: this.windows(), side: THREE.DoubleSide })],
      [roofs, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })],
    ] as const) {
      const blocks = new THREE.Mesh(shape, look);
      blocks.renderOrder = 7;
      this.made.push(look);
      this.group.add(blocks);
    }
  }
}
