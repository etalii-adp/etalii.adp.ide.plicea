/* Where the folders of a repository are in the picture, and the files around each: the folders are held apart by a force
   between all of them and held together by the lines to the folder they are in, as Gource and every force-directed graph
   have it, and the files of a folder are packed around it in rings, the largest in the middle. Nobody places them: a
   folder has no place a person can change. The force between folders that are far apart is that of the group they are in
   (Barnes and Hut), so that thousands of folders are moved in a few milliseconds. */

/** What the layout moves: a folder with the room its files take, and the one it is in. */
export interface Placed {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** how the others pushed it when that was last worked out */
  pushX: number;
  pushY: number;
  /** how far its files reach from its middle */
  room: number;
  readonly parent: Placed | undefined;
}

/** How large a file is drawn, by its bytes: large files are clearly larger, and the largest hide nothing. */
export const radiusOf = (bytes: number): number => Math.min(40, 1.6 + 0.55 * Math.max(0, bytes) ** 0.28);

const GAP = 1.6;
/** Packs circles around a middle in rings, in the order they are given: the place of each, and how far they reach. */
export function packed(radii: readonly number[]): { places: Array<[x: number, y: number]>; room: number } {
  const places: Array<[number, number]> = [];
  if (!radii.length) {
    return { places, room: 3 };
  }
  places.push([0, 0]);
  let reach = radii[0];
  let next = 1;
  while (next < radii.length) {
    /* a ring is as wide as the largest that is on it, which is its first */
    const ring = reach + GAP + radii[next];
    const on: number[] = [];
    let turned = 0;
    while (next + on.length < radii.length) {
      const radius = radii[next + on.length];
      const wide = 2 * Math.asin(Math.min(1, (radius + GAP / 2) / ring));
      if (on.length && turned + wide > Math.PI * 2) {
        break;
      }
      on.push(wide);
      turned += wide;
    }
    const spare = next + on.length < radii.length ? (Math.PI * 2 - turned) / on.length : 0;
    /* a ring that is not full is spread evenly as well, so that a folder of three files is no fan */
    const apart = spare || (Math.PI * 2 - turned) / on.length;
    let angle = ring;
    for (const wide of on) {
      angle += wide / 2 + apart / 2;
      places.push([Math.cos(angle) * ring, Math.sin(angle) * ring]);
      angle += wide / 2 + apart / 2;
    }
    reach = ring + radii[next];
    next += on.length;
  }
  return { places, room: reach };
}

/* the middle a folder is to have from that of the folder it is in: their rooms and a line between them */
const lineOf = (one: Placed, parent: Placed): number => one.room + parent.room + 14;

/** Places folders anew in a tree, each around the one it is in and away from what is above it: where a force can take
    over from without a knot. Children are given with the largest first. */
export function planted<T extends Placed>(root: T, childrenOf: (one: T) => readonly T[]): void {
  const reaches = new Map<T, number>();
  const reachOf = (one: T): number => {
    const children = childrenOf(one);
    const inner = children.map(reachOf);
    /* as far as a disc reaches that has room for all of them, with a third to spare */
    const reach = 1.15 * Math.sqrt(inner.reduce((sum, each) => sum + each * each, one.room * one.room)) + 6;
    reaches.set(one, reach);
    return reach;
  };
  reachOf(root);
  const place = (one: T, x: number, y: number, facing: number, open: number): void => {
    one.x = x;
    one.y = y;
    one.vx = one.vy = one.pushX = one.pushY = 0;
    const children = childrenOf(one);
    const whole = children.reduce((sum, child) => sum + (reaches.get(child) ?? 1), 0) || 1;
    let angle = facing - open / 2;
    for (const child of children) {
      const reach = reaches.get(child) ?? 1;
      const wide = (open * reach) / whole;
      const far = Math.max(lineOf(child, one), one.room + reach * 0.6);
      const to = angle + wide / 2;
      place(child, x + Math.cos(to) * far, y + Math.sin(to) * far, to, Math.PI * 1.35);
      angle += wide;
    }
  };
  place(root, 0, 0, -Math.PI / 2, Math.PI * 2);
}

/* the squares the folders are gathered in, in flat lists that are used again and again */
class Squares {
  private child = new Int32Array(0);
  private mass = new Float64Array(0);
  private mx = new Float64Array(0);
  private my = new Float64Array(0);
  private widest = new Float64Array(0);
  private one = new Int32Array(0);
  private count = 0;
  private size = 0;
  private left = 0;
  private top = 0;
  private nodes: readonly Placed[] = [];
  private stack = new Int32Array(1024);
  private stackSize = new Float64Array(1024);

  private grow(least: number): void {
    if (this.mass.length >= least) {
      return;
    }
    const wide = Math.max(least, this.mass.length * 2);
    const longer = (of: Float64Array): Float64Array<ArrayBuffer> => {
      const made = new Float64Array(wide);
      made.set(of);
      return made;
    };
    const child = new Int32Array(wide * 4);
    child.set(this.child);
    this.child = child;
    const one = new Int32Array(wide);
    one.set(this.one);
    this.one = one;
    this.mass = longer(this.mass);
    this.mx = longer(this.mx);
    this.my = longer(this.my);
    this.widest = longer(this.widest);
  }
  private square(): number {
    this.grow(this.count + 1);
    const at = this.count++;
    this.child.fill(-1, at * 4, at * 4 + 4);
    this.mass[at] = this.mx[at] = this.my[at] = this.widest[at] = 0;
    this.one[at] = -1;
    return at;
  }
  private hold(square: number, node: number): void {
    const { x, y, room } = this.nodes[node];
    const mass = massOf(this.nodes[node]);
    this.mass[square] += mass;
    this.mx[square] += x * mass;
    this.my[square] += y * mass;
    this.widest[square] = Math.max(this.widest[square], Math.min(room, WIDE));
  }
  /* gathers the nodes */
  read(nodes: readonly Placed[]): void {
    this.nodes = nodes;
    this.count = 0;
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const { x, y } of nodes) {
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
    this.left = left;
    this.top = top;
    this.size = Math.max(right - left, bottom - top, 1) * 1.001;
    this.square();
    nodes.forEach((_, node) => {
      this.add(node);
    });
  }
  private quarter(x: number, y: number, left: number, top: number, half: number): number {
    return (x >= left + half ? 1 : 0) + (y >= top + half ? 2 : 0);
  }
  private add(node: number): void {
    const { x, y } = this.nodes[node];
    let [square, left, top, size] = [0, this.left, this.top, this.size];
    for (let depth = 0; ; depth++) {
      const empty = !this.mass[square];
      const held = this.one[square];
      this.hold(square, node);
      if (empty) {
        this.one[square] = node;
        return;
      }
      /* two in one place, or as good as: the square holds both, as one */
      if (depth > 24) {
        return;
      }
      const half = size / 2;
      if (held >= 0) {
        const other = this.nodes[held];
        const to = square * 4 + this.quarter(other.x, other.y, left, top, half);
        const below = this.square();
        this.child[to] = below;
        this.hold(below, held);
        this.one[below] = held;
        this.one[square] = -1;
      }
      const quarter = this.quarter(x, y, left, top, half);
      const to = square * 4 + quarter;
      if (this.child[to] < 0) {
        const below = this.square();
        this.child[to] = below;
      }
      square = this.child[to];
      left += quarter & 1 ? half : 0;
      top += quarter & 2 ? half : 0;
      size = half;
    }
  }
  /* keeps every other node out of a wide one: only the squares it reaches into are looked at */
  clear(wide: Placed): void {
    const look = (square: number, left: number, top: number, size: number): void => {
      const reach = wide.room + WIDEST + APART;
      if (
        left > wide.x + reach ||
        top > wide.y + reach ||
        left + size < wide.x - reach ||
        top + size < wide.y - reach
      ) {
        return;
      }
      const held = this.one[square];
      if (held >= 0) {
        if (this.nodes[held] !== wide) {
          apart(wide, this.nodes[held]);
        }
        return;
      }
      const half = size / 2;
      for (let quarter = 0; quarter < 4; quarter++) {
        const below = this.child[square * 4 + quarter];
        if (below >= 0) {
          look(below, left + (quarter & 1 ? half : 0), top + (quarter & 2 ? half : 0), half);
        }
      }
    };
    look(0, this.left, this.top, this.size);
  }
  /* works out how a node is pushed away from the others, by their mass */
  push(node: Placed, index: number, warmth: number): void {
    let [forceX, forceY, deep] = [0, 0, 0];
    this.stack[deep] = 0;
    this.stackSize[deep++] = this.size;
    while (deep) {
      const square = this.stack[--deep];
      const size = this.stackSize[deep];
      const mass = this.mass[square];
      const held = this.one[square];
      if (held === index && mass === massOf(node)) {
        continue;
      }
      let dx = node.x - this.mx[square] / mass;
      let dy = node.y - this.my[square] / mass;
      let far = Math.hypot(dx, dy);
      const reach = Math.min(node.room, WIDE) + this.widest[square] + APART;
      if (far - size * 1.5 > REACH) {
        continue;
      }
      if (held < 0 && (size > far * 1.5 || far < reach + size)) {
        if (deep + 4 < this.stack.length) {
          for (let quarter = 0; quarter < 4; quarter++) {
            const below = this.child[square * 4 + quarter];
            if (below >= 0) {
              this.stack[deep] = below;
              this.stackSize[deep++] = size / 2;
            }
          }
          continue;
        }
      }
      if (far < 0.01) {
        /* two in one place go apart by their order, the same each time */
        dx = Math.cos(index * 2.4);
        dy = Math.sin(index * 2.4);
        far = 1;
      }
      if (far > REACH) {
        continue;
      }
      const force = (PUSH * mass * warmth) / (far * Math.max(far, 20));
      forceX += dx * force;
      forceY += dy * force;
    }
    node.pushX = forceX;
    node.pushY = forceY;
  }
}
/* Keeps the folders that are not wide out of each other: a folder is only held against those in its own cell and the
   ones around that, where every one it can overlap is. */
class Cells {
  private first = new Int32Array(0);
  private next = new Int32Array(0);

  keepApart(nodes: readonly Placed[]): void {
    let many = 256;
    while (many < nodes.length * 2) {
      many *= 2;
    }
    if (this.first.length !== many) {
      this.first = new Int32Array(many);
      this.next = new Int32Array(many);
    }
    this.first.fill(-1);
    for (const [index, node] of nodes.entries()) {
      if (node.room > WIDE) {
        continue;
      }
      const column = Math.floor(node.x / CELL);
      const row = Math.floor(node.y / CELL);
      for (let across = column - 1; across <= column + 1; across++) {
        for (let down = row - 1; down <= row + 1; down++) {
          /* cells far from each other can share a list; those in it that are not near are left alone */
          for (let other = this.first[this.listOf(across, down)]; other >= 0; other = this.next[other]) {
            const { x, y } = nodes[other];
            if (Math.floor(x / CELL) === across && Math.floor(y / CELL) === down) {
              apart(node, nodes[other]);
            }
          }
        }
      }
      const list = this.listOf(column, row);
      this.next[index] = this.first[list];
      this.first[list] = index;
    }
  }
  private listOf(column: number, row: number): number {
    return (Math.imul(column, 73_856_093) ^ Math.imul(row, 19_349_663)) & (this.first.length - 1);
  }
}
/* a folder that reaches further than this is kept out of the others by itself, so that a few of them do not make every
   folder near them be held against every other */
const WIDE = 40;
/* how much further than itself a wide one looks for others: another as wide as this is met halfway */
const WIDEST = 60;
/* how hard folders push each other, how far that reaches, and the least that is between the files of two */
const PUSH = 26;
const REACH = 500;
const APART = 8;
/* two that are not wide overlap only where they are nearer than this */
const CELL = 2 * WIDE + APART;
const massOf = (one: Placed): number => 1 + one.room / 14;
/* how many folders are pushed at once while a person looks */
const AT_ONCE = 600;
const SLOWED = 0.62;
const MOST = 60;
/* how long a frame takes where a page keeps up, in seconds, and for how many of them one step cools at most */
const FRAME = 1 / 60;
const MOST_FRAMES = 4;
/* below this warmth the folders slow down, so that they come to rest and do not stop at once */
const COOL = 0.08;

/* moves two folders that overlap out of each other, the smaller of the two going the most of the way */
function apart(wide: Placed, node: Placed): void {
  const dx = node.x - wide.x;
  const dy = node.y - wide.y;
  const reach = wide.room + node.room + APART;
  if (Math.abs(dx) >= reach || Math.abs(dy) >= reach) {
    return;
  }
  const far = Math.hypot(dx, dy) || 1;
  if (far < reach) {
    const out = ((reach - far) / far) * 0.35;
    const share = wide.room / (wide.room + node.room);
    node.vx += dx * out * share;
    node.vy += dy * out * share;
    wide.vx -= dx * out * (1 - share);
    wide.vy -= dy * out * (1 - share);
  }
}

/** Moves the folders of a tree: warm where the tree changed, and still once it has cooled. The first is the root, which
    stays in the middle; a folder comes after the one it is in. */
export class Forces {
  private readonly squares = new Squares();
  private readonly cells = new Cells();
  private warmth = 0;
  private turn = 0;

  /** something changed: from here on the folders move again, the more so the more that changed */
  warm(to = 0.5): void {
    this.warmth = Math.max(this.warmth, to);
  }
  get moving(): boolean {
    return this.warmth > 0.012;
  }
  /** Moves them once, for the time a frame took: on a slow computer they cool in fewer steps, not in more time. */
  step(nodes: readonly Placed[], seconds = FRAME, whole = false): void {
    if (!this.moving || !nodes.length) {
      return;
    }
    this.warmth *= 0.985 ** Math.min(MOST_FRAMES, seconds / FRAME);
    this.squares.read(nodes);
    /* Of very many folders the push on a part is worked out each time, so that a page keeps up with it. It holds until
       the next time for that part: a push now and then instead shakes them against the lines, which pull all the time.
       What overlaps is always moved apart, since that changes too fast to hold. */
    const parts = whole ? 1 : Math.ceil(nodes.length / AT_ONCE);
    this.turn = (this.turn + 1) % parts;
    for (let index = this.turn; index < nodes.length; index += parts) {
      this.squares.push(nodes[index], index, this.warmth);
    }
    this.cells.keepApart(nodes);
    for (const wide of nodes) {
      if (wide.room > WIDE) {
        this.squares.clear(wide);
      }
    }
    for (const node of nodes) {
      const parent = node.parent;
      if (!parent) {
        continue;
      }
      const dx = node.x - parent.x || 0.01;
      const dy = node.y - parent.y || 0.01;
      const far = Math.hypot(dx, dy);
      const pull = ((far - lineOf(node, parent)) / far) * 0.11;
      /* the one that is in the other gives way more */
      node.vx -= dx * pull * 0.8;
      node.vy -= dy * pull * 0.8;
      parent.vx += dx * pull * 0.2;
      parent.vy += dy * pull * 0.2;
    }
    const awake = Math.min(1, this.warmth / COOL);
    for (const node of nodes) {
      node.vx = (node.vx + node.pushX) * SLOWED;
      node.vy = (node.vy + node.pushY) * SLOWED;
      const fast = Math.hypot(node.vx, node.vy);
      const less = awake * (fast > MOST ? MOST / fast : 1);
      node.x += node.vx * less;
      node.y += node.vy * less;
    }
    const root = nodes[0];
    const [atX, atY] = [root.x, root.y];
    for (const node of nodes) {
      node.x -= atX;
      node.y -= atY;
    }
  }
}
