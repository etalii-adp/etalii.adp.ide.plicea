/* The graph of the cube, drawn over the 3D picture: nine circles, and on their crossings the 54 stickers. They fly in from
   the cube, which goes on turning beside them, small; a sticker that is pulled along one of its circles turns that layer. */
import { nth } from '../../../../../core/platform/present';
import type { Cube } from '../model/cube';
import { angleAt, type Circle, circleFor, CIRCLES, circlesAt, gliding, pulled, REACH, type Spot, SPOTS } from '../model/graph';
import type { Axis } from '../model/turns';
import { STICKERS } from './colours';
import type { Moving } from './player';

const SVG = 'http://www.w3.org/2000/svg';
const NODE = 0.092;
/* the plastic of the cube, in every theme */
const PLASTIC = '#141518';
const TITLE = 26;

export interface GraphAsks {
  readonly free: () => boolean;
  readonly hold: (axis: Axis, layer: number, angle: number) => void;
  readonly let: (axis: Axis, layer: number, angle: number) => void;
  readonly clicked: (sticker: number) => void;
}
/** How the graph and the small cube beside it share the room, in pixels. */
export interface Room {
  readonly middle: Spot;
  /** How long 1 of the graph is. */
  readonly unit: number;
  /** Where the middle of the cube comes, and how large it is there. */
  readonly cube: Spot;
  readonly small: number;
}
export function roomIn(width: number, height: number): Room {
  const side = Math.max(120, Math.min(width - 24, height - 2 * TITLE));
  const small = width > side * 1.35 ? 0.34 : 0.22;
  const wide = height * small;
  /* where there is room the graph moves over, so that the cube and the name of the step have a place of their own */
  const free = Math.max(width / 2, Math.min(width - 12 - side / 2, 12 + wide + side * 0.6));
  return {
    middle: [free, height / 2],
    unit: side / 2 / REACH,
    cube: [Math.max(12 + wide * 0.45, free - side * 0.47 - wide * 0.5), height - TITLE - wide * 0.45],
    small,
  };
}
/** What there is to show of the graph at a moment. */
export interface Seen {
  readonly cube: Cube;
  readonly moving: Moving | undefined;
  /** The stickers that are lit up. */
  readonly lit: ReadonlySet<number>;
  /** How far the graph is there, 0 to 1. */
  readonly share: number;
  /** How far a party is: 1 as it begins, 0 when it is over. */
  readonly cheer: number;
  readonly room: Room;
  /** Where the sticker is on the cube, in pixels. */
  readonly from: (sticker: number) => Spot;
}
interface Pull {
  readonly pointer: number;
  readonly sticker: number | undefined;
  readonly x: number;
  readonly y: number;
  circle: Circle | undefined;
  /** The angle of the pointer at the last moment, and how far round it went since it took hold. */
  last: number;
  gone: number;
}
const make = (name: string, into: Element, attributes: Readonly<Record<string, string | number>>): SVGElement => {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, String(value));
  }
  into.append(element);
  return element;
};
const set = (element: Element, values: Readonly<Record<string, number>>): void => {
  for (const [key, value] of Object.entries(values)) {
    element.setAttribute(key, value.toFixed(2));
  }
};
const within = (share: number): number => Math.max(0, Math.min(1, share));
const soft = (share: number): number => share * share * (3 - 2 * share);
const axisOf = ({ axis }: Circle): Axis => [axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0];

export class GraphView {
  private readonly svg: SVGSVGElement;
  private readonly asks: GraphAsks;
  private readonly lines: SVGElement[];
  private readonly wide: SVGElement[];
  private readonly names: SVGElement[];
  private readonly nodes: SVGElement[];
  private readonly still: SVGElement;
  private readonly above: SVGElement;
  private room: Room = roomIn(600, 600);
  private pull: Pull | undefined;
  private near: readonly Circle[] = [];
  private turning = '';

  constructor(host: HTMLElement, asks: GraphAsks) {
    this.asks = asks;
    this.svg = document.createElementNS(SVG, 'svg');
    this.svg.classList.add('games-rubics-graph');
    this.svg.setAttribute('role', 'img');
    this.svg.setAttribute('aria-label', 'The cube as a graph: a circle for each layer, and a sticker where two layers cross');
    host.append(this.svg);
    this.lines = CIRCLES.map(() => make('circle', this.svg, { class: 'games-rubics-circle', pathLength: 1 }));
    this.wide = CIRCLES.map((_, at) => make('circle', this.svg, { class: 'games-rubics-grip', 'data-circle': at }));
    this.names = CIRCLES.map(one => {
      const name = make('text', this.svg, { class: 'games-rubics-letter' });
      name.textContent = one.letter;
      return name;
    });
    this.still = make('g', this.svg, {});
    this.above = make('g', this.svg, {});
    this.nodes = SPOTS.map((_, at) => make('circle', this.still, { class: 'games-rubics-node', 'data-sticker': at, stroke: PLASTIC }));
    this.svg.addEventListener('pointerdown', this.pressed);
    this.svg.addEventListener('pointermove', this.moved);
    this.svg.addEventListener('pointerup', this.dropped);
    this.svg.addEventListener('pointercancel', this.dropped);
    this.svg.addEventListener('pointerleave', this.left);
    this.svg.style.display = 'none';
  }
  dispose(): void {
    this.svg.remove();
  }
  private place([x, y]: Spot): Spot {
    const { middle, unit } = this.room;
    return [middle[0] + x * unit, middle[1] + y * unit];
  }

  /* ---- drawing ---- */

  draw(seen: Seen): void {
    const { share, moving, room } = seen;
    this.svg.style.display = share > 0 ? '' : 'none';
    if (share <= 0) {
      return;
    }
    this.room = room;
    this.svg.classList.toggle('there', share === 1);
    const glides = moving && gliding(moving.axis, moving.layers, moving.angle);
    this.raise(moving, glides);
    this.drawCircles(moving, share);
    this.nodes.forEach((node, index) => {
      const [x, y] = this.place(glides?.get(index) ?? nth(SPOTS, index));
      /* face by face they leave the cube */
      const gone = soft(within((share - 0.05 - Math.floor(index / 9) * 0.05 - (index % 9) * 0.008) / 0.62));
      const [a, b] = share < 1 ? seen.from(index) : [x, y];
      const beat = seen.cheer > 0 ? Math.max(0, Math.sin((1 - seen.cheer) * 14 - Math.hypot(...nth(SPOTS, index)) * 3)) * seen.cheer : 0;
      set(node, { cx: a + (x - a) * gone, cy: b + (y - b) * gone, r: room.unit * NODE * (0.6 + 0.4 * gone) * (1 + 0.35 * beat) });
      node.setAttribute('fill', STICKERS[nth(seen.cube, index)] ?? '#777');
      node.style.opacity = String(within(gone * 12));
      node.classList.toggle('lit', seen.lit.has(index));
    });
  }
  /* what moves goes over what stays */
  private raise(moving: Moving | undefined, glides: ReadonlyMap<number, Spot> | undefined): void {
    const turning = moving ? `${moving.axis.join()}|${moving.layers.join()}` : '';
    if (turning !== this.turning) {
      this.turning = turning;
      this.nodes.forEach((node, index) => {
        const layer = glides?.has(index) ? this.above : this.still;
        if (node.parentNode !== layer) {
          layer.append(node);
        }
      });
    }
  }
  private drawCircles(moving: Moving | undefined, share: number): void {
    CIRCLES.forEach((circle, at) => {
      const { axis, layer, middle, radius } = circle;
      const [cx, cy] = this.place(middle);
      const r = radius * this.room.unit;
      const [line, wide, name] = [nth(this.lines, at), nth(this.wide, at), nth(this.names, at)];
      set(line, { cx, cy, r });
      set(wide, { cx, cy, r });
      const drawn = soft(within((share - 0.35 - at * 0.03) / 0.4));
      line.style.strokeDashoffset = String(1 - drawn);
      const along = moving ? nth(moving.axis, axis) : 0;
      line.classList.toggle('on', along !== 0 && !!moving?.layers.includes(layer * along));
      line.classList.toggle('near', !moving && this.near.includes(circle));
      /* its letter stands on the line, at the side away from the other circles */
      const long = Math.hypot(...middle);
      set(name, { x: cx + (middle[0] / long) * r, y: cy + (middle[1] / long) * r });
      name.style.opacity = String(within((share - 0.8) * 5));
    });
  }

  /* ---- the pointer ---- */

  private spotOf(event: PointerEvent): Spot {
    const box = this.svg.getBoundingClientRect();
    const { middle, unit } = this.room;
    return [(event.clientX - box.left - middle[0]) / unit, (event.clientY - box.top - middle[1]) / unit];
  }
  /* what is under the pointer: a sticker, or else a circle between its stickers */
  private under(event: PointerEvent): { sticker?: number; circle?: Circle } {
    const { sticker, circle } = (event.target as SVGElement).dataset;
    return sticker !== undefined ? { sticker: Number(sticker) } : circle !== undefined ? { circle: nth(CIRCLES, Number(circle)) } : {};
  }
  private light(circles: readonly Circle[]): void {
    this.near = circles;
    this.lines.forEach((line, at) => {
      line.classList.toggle('near', circles.includes(nth(CIRCLES, at)));
    });
  }
  private readonly left = (): void => {
    if (!this.pull) {
      this.light([]);
    }
  };
  private readonly pressed = (event: PointerEvent): void => {
    const { sticker, circle } = this.under(event);
    if (this.pull || event.button !== 0 || (sticker === undefined && !circle)) {
      return;
    }
    event.preventDefault();
    this.svg.setPointerCapture(event.pointerId);
    this.pull = {
      pointer: event.pointerId,
      sticker,
      x: event.clientX,
      y: event.clientY,
      circle: this.asks.free() ? circle : undefined,
      last: circle ? angleAt(circle.middle, this.spotOf(event)) : 0,
      gone: 0,
    };
    this.svg.classList.add('held');
  };
  private readonly moved = (event: PointerEvent): void => {
    const { pull } = this;
    if (!pull) {
      const { sticker, circle } = this.under(event);
      this.light(!this.asks.free() ? [] : sticker !== undefined ? circlesAt(sticker) : circle ? [circle] : []);
      return;
    }
    if (event.pointerId !== pull.pointer) {
      return;
    }
    const spot = this.spotOf(event);
    const [dx, dy] = [event.clientX - pull.x, event.clientY - pull.y];
    if (!pull.circle && pull.sticker !== undefined && Math.hypot(dx, dy) > 7 && this.asks.free()) {
      pull.circle = circleFor(pull.sticker, dx, dy);
      pull.last = angleAt(pull.circle.middle, nth(SPOTS, pull.sticker));
    }
    const { circle } = pull;
    if (circle) {
      const now = angleAt(circle.middle, spot);
      const step = now - pull.last;
      pull.gone += step - Math.round(step / (2 * Math.PI)) * 2 * Math.PI;
      pull.last = now;
      this.asks.hold(axisOf(circle), circle.layer, pulled(circle, pull.sticker, pull.gone));
    }
  };
  private readonly dropped = (event: PointerEvent): void => {
    const { pull } = this;
    if (!pull || event.pointerId !== pull.pointer) {
      return;
    }
    this.pull = undefined;
    this.svg.classList.remove('held');
    this.light([]);
    if (pull.circle && pull.gone) {
      this.asks.let(axisOf(pull.circle), pull.circle.layer, pulled(pull.circle, pull.sticker, pull.gone));
    } else if (pull.sticker !== undefined) {
      this.asks.clicked(pull.sticker);
    }
  };
}
