/* What moves the cube from how it is shown to how the document has it, one turn at a time: forwards, backwards where turns
   were taken back, faster or slower at any moment, and stopped in a whole position. It knows no picture and no clock of
   its own, so it can be tested without either. */
import { type Cube, SOLVED, turned } from '../model/cube';
import { type Axis, backwards, isWhole, turning } from '../model/turns';

/** What turns at this moment: which layers, about what, and how far, in quarters clockwise as seen from the outside. */
export interface Moving {
  readonly axis: Axis;
  readonly layers: readonly number[];
  readonly angle: number;
}
interface Active {
  readonly axis: Axis;
  readonly layers: readonly number[];
  readonly from: number;
  readonly to: number;
  readonly lasts: number;
  /** The turn that is made once it arrives, or that is taken back. */
  readonly then: { readonly push?: string; readonly pop?: true };
  share: number;
}
interface Waiting {
  readonly turn: string;
  readonly pop: boolean;
}
const QUARTER = 0.46;
const HALF = 0.68;
const WHOLE = 0.85;
/* a scramble and a way back are watched, not studied */
const QUICK = 2.6;
const MOST = 3;

export const eased = (share: number): number => share * share * (3 - 2 * share);
const lastsOf = (turn: string): number => (isWhole(turn) ? WHOLE : turn.endsWith('2') ? HALF : QUARTER);

export class Player {
  /** How fast it goes: 1 as it is taught, 2 twice as fast. */
  speed = 1;
  /** Whether the turns that wait go on waiting; the one that is being made is finished. */
  resting = false;
  private seen: { start: Cube; made: readonly string[]; cube: Cube } | undefined;
  private start: Cube = SOLVED;
  private made: string[] = [];
  private waiting: Waiting[] = [];
  private active: Active | undefined;
  private pace = 1;
  private stopping: ((made: readonly string[]) => void) | undefined;

  /** The turns that are made as far as is shown. */
  get shown(): readonly string[] {
    return this.made;
  }
  get cube(): Cube {
    if (this.seen?.made !== this.made || this.seen.start !== this.start) {
      this.seen = { start: this.start, made: this.made, cube: turned(this.start, this.made) };
    }
    return this.seen.cube;
  }
  get moving(): Moving | undefined {
    const { active } = this;
    return active && { axis: active.axis, layers: active.layers, angle: active.from + (active.to - active.from) * eased(active.share) };
  }
  /** Whether anything turns or is to turn, but for a layer a person holds. */
  get busy(): boolean {
    return !!this.active || this.waiting.length > 0;
  }
  /** The turn that is being made, for whoever marks it. */
  get turn(): { readonly at: number; readonly back: boolean } | undefined {
    const then = this.active?.then;
    return then?.push ? { at: this.made.length, back: false } : then?.pop ? { at: this.made.length - 1, back: true } : undefined;
  }

  /** Shows the cube as it is after some turns, at once. */
  jump(start: Cube, all: readonly string[]): void {
    this.start = start;
    this.made = [...all];
    this.waiting = [];
    this.active = undefined;
    this.stopping = undefined;
  }
  /** Turns the cube to how it is after some turns: what differs is taken back, and what is new is made. */
  to(start: Cube, all: readonly string[], watched: boolean): void {
    if (start.join('') !== this.start.join('')) {
      this.jump(start, all);
      return;
    }
    this.stopping = undefined;
    const then = this.active?.then;
    /* where the cube looks the same already, as after a new beginning, there is nothing to turn on the way */
    if (!then && !this.waiting.length && !watched) {
      this.skipTo(all);
    }
    const reached = then?.push ? [...this.made, then.push] : then?.pop ? this.made.slice(0, -1) : this.made;
    const same = reached.findIndex((turn, at) => turn !== all[at]);
    const common = same < 0 ? Math.min(reached.length, all.length) : same;
    this.waiting = [
      ...reached.slice(common).map(turn => ({ turn, pop: true })).reverse(),
      ...all.slice(common).map(turn => ({ turn, pop: false })),
    ];
    const seconds = this.waiting.reduce((sum, one) => sum + lastsOf(one.turn), 0);
    this.pace = watched || this.waiting.length <= 2 ? 1 : Math.max(QUICK, seconds / MOST);
  }
  /* takes the longest beginning of the new turns that comes to the cube as it looks now, so that a solved cube that is
     scrambled again is not turned all the way back first */
  private skipTo(all: readonly string[]): void {
    const same = this.made.findIndex((turn, at) => turn !== all[at]);
    if (same < 0) {
      return;
    }
    const now = this.cube.join('');
    for (let count = all.length; count >= 0; count--) {
      if (turned(this.start, all.slice(0, count)).join('') === now) {
        this.made = all.slice(0, count);
        return;
      }
    }
  }
  /** Stops: what waits is left out, and the layer that turns goes to the nearest whole position. */
  stop(settled: (made: readonly string[]) => void): void {
    this.waiting = [];
    const { active } = this;
    if (!active) {
      settled(this.made);
      return;
    }
    this.stopping = settled;
    this.pace = 1;
    if (eased(active.share) < 0.5) {
      const angle = this.moving?.angle ?? 0;
      this.active = { ...active, from: angle, to: active.from, lasts: active.lasts * 0.6, share: 0, then: {} };
    }
  }

  /** A person holds a layer and turns it by hand, by quarters and parts of them. */
  hold(axis: Axis, layers: readonly number[], angle: number): void {
    if (!this.waiting.length) {
      this.active = { axis, layers, from: angle, to: angle, lasts: Infinity, share: 0, then: {} };
    }
  }
  /** The layer is let go: it falls into the nearest quarter, and the turn that is, where there is one, is made. */
  letGo(push: string | undefined, quarters: number): void {
    const { active } = this;
    if (active && active.lasts === Infinity) {
      this.pace = 1;
      this.active = { ...active, to: quarters, lasts: 0.16, share: 0, then: push ? { push } : {} };
    }
  }
  get held(): boolean {
    return this.active?.lasts === Infinity;
  }

  /** Goes on by so many seconds; answers whether anything moved. */
  tick(seconds: number): boolean {
    if (this.held || !this.busy) {
      return false;
    }
    let left = seconds * this.speed * this.pace;
    while (left > 0) {
      this.active ??= this.resting ? undefined : this.next();
      const { active } = this;
      if (!active) {
        break;
      }
      const need = (1 - active.share) * active.lasts;
      if (left < need) {
        active.share += left / active.lasts;
        break;
      }
      left -= need;
      this.arrive(active);
    }
    return true;
  }
  private next(): Active | undefined {
    const one = this.waiting.shift();
    if (!one) {
      return undefined;
    }
    const { axis, layers, quarters } = turning(one.pop ? backwards(one.turn) : one.turn);
    /* a half turn that is taken back goes back the way it came */
    const to = one.pop && one.turn.endsWith('2') ? -2 : quarters;
    return { axis, layers, from: 0, to, lasts: lastsOf(one.turn), share: 0, then: one.pop ? { pop: true } : { push: one.turn } };
  }
  private arrive({ then }: Active): void {
    this.active = undefined;
    if (then.push) {
      this.made = [...this.made, then.push];
    } else if (then.pop) {
      this.made = this.made.slice(0, -1);
    }
    if (this.stopping) {
      const settled = this.stopping;
      this.stopping = undefined;
      settled(this.made);
    }
  }
}
