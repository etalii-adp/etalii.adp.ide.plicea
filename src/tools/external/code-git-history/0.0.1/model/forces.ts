/* The forces that push the folders of a repository apart until nothing overlaps. */
import { CELL, type Placed, Squares, WIDE, apart, lineOf } from './layout';
import { nth } from '../../../../../core/platform/present';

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
          for (let other = nth(this.first, this.listOf(across, down)); other >= 0; other = nth(this.next, other)) {
            const { x, y } = nth(nodes, other);
            if (Math.floor(x / CELL) === across && Math.floor(y / CELL) === down) {
              apart(node, nth(nodes, other));
            }
          }
        }
      }
      const list = this.listOf(column, row);
      this.next[index] = nth(this.first, list);
      this.first[list] = index;
    }
  }
  private listOf(column: number, row: number): number {
    return (Math.imul(column, 73_856_093) ^ Math.imul(row, 19_349_663)) & (this.first.length - 1);
  }
}
/* how many folders are pushed at once while a person looks */
const AT_ONCE = 600;
const SLOWED = 0.62;
const MOST = 60;
/* how long a frame takes where a page keeps up, in seconds, and for how many of them one step cools at most */
const FRAME = 1 / 60;
const MOST_FRAMES = 4;
/* below this warmth the folders slow down, so that they come to rest and do not stop at once */
const COOL = 0.08;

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
      this.squares.push(nth(nodes, index), index, this.warmth);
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
    const root = nth(nodes, 0);
    const [atX, atY] = [root.x, root.y];
    for (const node of nodes) {
      node.x -= atX;
      node.y -= atY;
    }
  }
}
