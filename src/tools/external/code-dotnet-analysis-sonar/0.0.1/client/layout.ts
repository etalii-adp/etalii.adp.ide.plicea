/* Where the blocks of a heat map are: a treemap of a hierarchy of paths, each block as large as what it stands for, laid
   out squarified (Bruls, Huizing and van Wijk, 2000), so that the blocks are as near to squares as they can be, which
   are the easiest to compare. A folder is a frame with its name around what it holds; one too small for that is one
   block. */

/** What a block stands for: a path with / between its folders, and how large it is. */
export interface Leaf {
  readonly path: string;
  readonly value: number;
}
export interface Branch<L extends Leaf> {
  /* its name in the folder that holds it; folders that hold one folder alone are one, as src/Atlas.Grid */
  readonly name: string;
  readonly path: string;
  readonly value: number;
  readonly children: ReadonlyArray<Branch<L>>;
  /* every leaf at or below it */
  readonly leaves: readonly L[];
}
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
/** A block that is drawn. */
export interface Block<L extends Leaf> extends Box {
  readonly of: Branch<L>;
  /* a folder's frame, which its blocks are drawn on, or a block */
  readonly kind: 'frame' | 'block';
}

/** The hierarchy of paths below a folder. */
export function branchOf<L extends Leaf>(leaves: readonly L[], folder = ''): Branch<L> {
  const below = folder ? `${folder}/` : '';
  return grown(
    folder.slice(folder.lastIndexOf('/') + 1),
    folder,
    leaves.filter(one => one.value > 0 && (one.path === folder || one.path.startsWith(below))),
  );
}
function grown<L extends Leaf>(name: string, path: string, leaves: readonly L[]): Branch<L> {
  const value = leaves.reduce((sum, one) => sum + one.value, 0);
  const from = path ? path.length + 1 : 0;
  const parts = new Map<string, L[]>();
  for (const one of leaves) {
    if (one.path.length <= from) {
      continue;
    }
    const cut = one.path.indexOf('/', from);
    const part = cut < 0 ? one.path : one.path.slice(0, cut);
    const held = parts.get(part);
    if (held) {
      held.push(one);
    } else {
      parts.set(part, [one]);
    }
  }
  const children = [...parts].map(([part, held]) => {
    const child = grown(part.slice(from), part, held);
    /* a folder that holds one folder alone is one with it */
    const [only] = child.children;
    return child.children.length === 1 && only?.children.length
      ? { ...only, name: `${child.name}/${only.name}` }
      : child;
  });
  children.sort((a, b) => b.value - a.value);
  return { name, path, value, children, leaves };
}

/* the worst shape of a row of areas laid along a side: how many times longer than wide */
function worst(row: readonly number[], side: number): number {
  const sum = row.reduce((all, one) => all + one, 0);
  const most = Math.max(...row);
  const least = Math.min(...row);
  return Math.max((side * side * most) / (sum * sum), (sum * sum) / (side * side * least));
}
/** The boxes of values within a box, in the order of the values, which is the largest first. */
export function squarified(values: readonly number[], within: Box): Box[] {
  const total = values.reduce((all, one) => all + one, 0);
  const boxes: Box[] = [];
  if (!total || within.width <= 0 || within.height <= 0) {
    return values.map(() => ({ x: within.x, y: within.y, width: 0, height: 0 }));
  }
  const scale = (within.width * within.height) / total;
  let { x, y, width, height } = within;
  let at = 0;
  while (at < values.length) {
    const side = Math.min(width, height);
    const row = [(values[at] ?? 0) * scale];
    let shape = worst(row, side);
    for (let next = at + 1; next < values.length; next++) {
      const wider = [...row, (values[next] ?? 0) * scale];
      const then = worst(wider, side);
      if (then > shape) {
        break;
      }
      row.push((values[next] ?? 0) * scale);
      shape = then;
    }
    const area = row.reduce((all, one) => all + one, 0);
    const thick = side ? area / side : 0;
    let along = 0;
    for (const one of row) {
      const long = thick ? one / thick : 0;
      boxes.push(
        width >= height
          ? { x, y: y + along, width: thick, height: long }
          : { x: x + along, y, width: long, height: thick },
      );
      along += long;
    }
    if (width >= height) {
      x += thick;
      width -= thick;
    } else {
      y += thick;
      height -= thick;
    }
    at += row.length;
  }
  return boxes;
}

/* the name of a folder above its blocks, the gap around them, and what a folder needs to be drawn as a frame */
const HEAD = 17;
const GAP = 2;
const FRAME: Box = { x: 0, y: 0, width: 46, height: 40 };
/* the most blocks a map has: with more, small folders are one block each */
const MOST = 1500;

/** The blocks of a hierarchy within a box, the frames before what is on them. */
export function blocksIn<L extends Leaf>(root: Branch<L>, within: Box): Array<Block<L>> {
  let least = FRAME;
  let blocks = laid(root, within, least);
  while (blocks.length > MOST && least.width < Math.max(within.width, within.height)) {
    least = { ...least, width: least.width * 1.5, height: least.height * 1.5 };
    blocks = laid(root, within, least);
  }
  return blocks;
}
function laid<L extends Leaf>(root: Branch<L>, within: Box, least: Box): Array<Block<L>> {
  const blocks: Array<Block<L>> = [];
  const lay = (branch: Branch<L>, box: Box): void => {
    const boxes = squarified(
      branch.children.map(one => one.value),
      box,
    );
    branch.children.forEach((child, index) => {
      const room = boxes[index];
      if (!room || room.width < 1 || room.height < 1) {
        return;
      }
      if (!child.children.length || room.width < least.width || room.height < least.height) {
        blocks.push({ ...room, of: child, kind: 'block' });
        return;
      }
      blocks.push({ ...room, of: child, kind: 'frame' });
      lay(child, {
        x: room.x + GAP,
        y: room.y + HEAD,
        width: room.width - 2 * GAP,
        height: room.height - HEAD - GAP,
      });
    });
  };
  lay(root, within);
  return blocks;
}
