/* The player of a history: it reads the course of the history and its commits from the service, part after part and
   ahead of where it is, lets time go by and plays the commits in the scene, and looks at the scene the way that was
   chosen. It knows its canvas and nothing else of the page; what a person sees around the picture is told in `says`,
   and is what the hook of the view (opened.ts) draws. */
import { still, zoomedAround, type PlaneView } from '../../../../../core/client/common/tool/kit';
import {
  beginningOf,
  DAY,
  indexAt,
  PORTION,
  speedFor,
  STRETCH,
  type ColouredBy,
  type Commit,
  type Course,
  type SizedFile,
  type Touched,
} from '../model/history';
import { Scene, type Box, type Person, type Thing } from '../model/scene';
import { Colours, paint, Types } from './draw';

/** The ways the picture is looked at. */
export const MODES = [
  { mode: 'all', label: 'Fit All', icon: 'full-screen', title: 'Keep the whole repository in view' },
  {
    mode: 'track',
    label: 'Track Changes',
    icon: 'target',
    title: 'Follow everyone who is at work, and what they change',
  },
  { mode: 'latest', label: 'Fit Latest Changes', icon: 'commit', title: 'Keep the files of the last commit in view' },
  {
    mode: 'person',
    label: 'Follow Contributor',
    icon: 'user',
    title: 'Follow the selected contributor, or else the busiest',
  },
  { mode: 'manual', label: 'Manual', icon: 'move', title: 'Pan and zoom by hand; panning or zooming starts it too' },
] as const;
export type Mode = (typeof MODES)[number]['mode'];

/** What is asked of the service. */
export interface Asks {
  course: () => Promise<Course>;
  commits: (from: number, count: number) => Promise<Commit[]>;
  files: (at?: number) => Promise<SizedFile[]>;
  touched: (from: number, count: number) => Promise<Touched>;
}
/** What the player tells the page around the picture. */
export interface Says {
  /** something a person sees around the picture is another */
  changed: () => void;
  failed: (error: unknown) => void;
}

const LIMITS = { least: 0.01, most: 12 };
/* how far a fitted picture is zoomed in at most, and the room left around it */
const CLOSEST = 2.4;
const AROUND = 46;
/* how many commits before a moment show who was at work then */
const BEFORE = 24;
/* the most commits that are played in one frame: more than these wait for the next one */
const AT_ONCE = 250;
/* a frame that takes longer than this many milliseconds is a slow one */
const SLOW = 45;
/* A time without commits takes no longer than this, in seconds: what is more of it is skipped. It is the same at every
   speed, or a slower one would skip more and be over sooner. */
const QUIET = 1.2;

/* Plays the history: moves the scene from commit to commit as time passes, and skips the quiet times. */
export class Player {
  readonly scene = new Scene();
  readonly types = new Types();
  course: Course | undefined;
  /* the moment that shows */
  at = 0;
  playing = false;
  /* waits for the service: at the start, where a moment is gone to, and where the commits are not here yet */
  reading = true;
  /* in days for each second; 0 until the history is known, or a person chose one */
  speed = 0;
  mode: Mode = 'all';
  names = true;
  picked: Thing | undefined;
  only: string | undefined;
  /* what the files are coloured by, and whether it is still being read who changed some of them last */
  by: ColouredBy = 'type';
  learning = false;
  /* what stands over the left of the picture: what is fitted into view is kept beside it */
  beside = 0;
  view: PlaneView = { x: 0, y: 0, k: 1 };
  /* the next commit to play, by how many come before it */
  private next = 0;
  private readonly portions = new Map<number, Commit[]>();
  private readonly coming = new Set<number>();
  /* Who changed the files last before what was played is read from the newest commit back, only where a person wants to
     see it: how many commits are left to read, a count that ends an earlier reading, and what was read already. */
  private unread = 0;
  private lesson = 0;
  private readonly stretches = new Map<number, Touched>();
  /* counts the moments gone to: what was read for an earlier one is let go of */
  private going = 0;
  private frame = 0;
  private turnedAt = 0;
  private wide = 0;
  private high = 0;
  private placed = false;
  private colours: Colours | undefined;
  private coloursAt = 0;
  private told = 0;
  /* until when the picture is drawn while nothing plays: what stands still is not drawn sixty times a second */
  private awake = 0;
  private ended = false;
  /* how long a frame takes while it plays, in milliseconds: where a computer draws a large repository slowly it is
     drawn less sharply until it is paused */
  private pace = 16;
  private coarse = false;

  private readonly canvas: HTMLCanvasElement;
  private readonly asks: Asks;
  private readonly says: Says;

  constructor(canvas: HTMLCanvasElement, asks: Asks, says: Says) {
    this.canvas = canvas;
    this.asks = asks;
    this.says = says;
  }

  private tell(): void {
    this.wake();
    this.says.changed();
  }
  /** Draws the picture again for a while, as after something of it changed. */
  wake(): void {
    this.awake = performance.now() + 2500;
  }

  /** Reads the history and shows the repository as it is now. */
  async open(): Promise<void> {
    this.frame = requestAnimationFrame(this.turn);
    try {
      const course = await this.asks.course();
      if (this.ended) {
        return;
      }
      this.course = course;
      this.speed ||= speedFor(course);
      await this.goTo(course.last);
    } catch (error) {
      this.reading = false;
      this.says.failed(error);
      this.tell();
    }
  }
  close(): void {
    this.ended = true;
    cancelAnimationFrame(this.frame);
  }

  /** Shows the repository as it was at a moment, with who was at work just before it. */
  async goTo(moment: number): Promise<void> {
    const course = this.course;
    if (!course) {
      return;
    }
    const turn = ++this.going;
    const at = beginningOf(course, Math.min(Math.max(moment, course.first), course.last));
    const index = indexAt(course, at);
    this.at = at;
    this.reading = true;
    this.tell();
    try {
      const from = Math.max(0, index - BEFORE);
      const [files, before] = await Promise.all([
        index ? this.asks.files(at >= course.last ? undefined : Math.floor(at)) : [],
        index ? this.asks.commits(from, index - from) : [],
      ]);
      if (turn !== this.going || this.ended) {
        return;
      }
      this.next = index;
      this.unread = index;
      this.picked = undefined;
      this.scene.clearPeople();
      this.scene.hold(files);
      this.types.learn(this.scene.files.values());
      for (const commit of before) {
        this.scene.play(commit, true);
      }
      this.reading = false;
      this.readAhead();
      void this.learn();
    } catch (error) {
      if (turn === this.going) {
        this.reading = false;
        this.playing = false;
        this.says.failed(error);
      }
    }
    this.tell();
  }
  /** Plays, from the beginning where the end shows, or pauses. */
  toggle(): void {
    const course = this.course;
    if (!course?.total) {
      return;
    }
    this.playing = !this.playing;
    /* by the moment, which is the one gone to also while its files are still being read */
    if (this.playing && this.at >= course.last) {
      void this.goTo(course.first);
    }
    this.tell();
  }
  look(mode: Mode): void {
    this.mode = mode;
    this.tell();
  }
  /** Colours the files by something else. */
  colourBy(by: ColouredBy): void {
    this.by = by;
    this.only = undefined;
    void this.learn();
    this.tell();
  }
  get dark(): boolean {
    return !!this.colours?.dark;
  }
  /* reads who changed the files last, back from where the history was taken up, until it is known of each of them */
  private async learn(): Promise<void> {
    const lesson = ++this.lesson;
    this.learning = false;
    if (this.by !== 'person' || !this.unread || !this.scene.untouched()) {
      return;
    }
    this.learning = true;
    try {
      while (this.unread > 0) {
        const from = Math.floor((this.unread - 1) / STRETCH) * STRETCH;
        const whole = this.unread - from === STRETCH;
        const touched =
          (whole ? this.stretches.get(from) : undefined) ?? (await this.asks.touched(from, this.unread - from));
        if (lesson !== this.lesson || this.ended) {
          return;
        }
        if (whole) {
          this.stretches.set(from, touched);
        }
        this.unread = from;
        const more = this.scene.touched(touched);
        this.tell();
        if (!more) {
          break;
        }
      }
    } catch (error) {
      if (lesson !== this.lesson) {
        return;
      }
      this.says.failed(error);
    }
    this.learning = false;
    this.tell();
  }
  pick(thing: Thing | undefined): void {
    this.picked = thing;
    this.tell();
  }
  /** Moves or zooms the picture by hand, which is a way of looking of its own. */
  move(dx: number, dy: number): void {
    this.view = { ...this.view, x: this.view.x + dx, y: this.view.y + dy };
    this.byHand();
  }
  zoom(factor: number, x = this.wide / 2, y = this.high / 2): void {
    this.view = zoomedAround(this.view, factor, x, y, LIMITS);
    this.byHand();
  }
  private byHand(): void {
    this.wake();
    if (this.mode !== 'manual') {
      this.mode = 'manual';
      this.tell();
    }
  }
  /** What is under a place of the canvas. */
  under(x: number, y: number): Thing | undefined {
    const { view } = this;
    return this.scene.at((x - view.x) / view.k, (y - view.y) / view.k, 5 / view.k);
  }
  /** Who is followed: the one that is selected, or else who works now. */
  followed(): Person | undefined {
    const shown = this.scene.shown();
    const picked = shown.find(person => person === this.picked);
    return (
      picked ??
      shown.reduce<Person | undefined>((most, one) => (one.commits > (most?.commits ?? 0) ? one : most), undefined)
    );
  }

  /* the commits that come next, read before they are played */
  private readAhead(): void {
    const course = this.course;
    if (!course) {
      return;
    }
    const first = Math.floor(this.next / PORTION);
    for (const portion of this.portions.keys()) {
      if (portion < first || portion > first + 6) {
        this.portions.delete(portion);
      }
    }
    for (let portion = first; portion < first + 4 && portion * PORTION < course.total; portion++) {
      if (this.portions.has(portion) || this.coming.has(portion)) {
        continue;
      }
      this.coming.add(portion);
      this.asks
        .commits(portion * PORTION, PORTION)
        .then(
          commits => this.portions.set(portion, commits),
          (error: unknown) => {
            /* the history stops where it cannot be read on, rather than asking again and again */
            this.playing = false;
            this.says.failed(error);
            this.tell();
          },
        )
        .finally(() => this.coming.delete(portion));
    }
  }
  private advance(seconds: number): void {
    const course = this.course;
    if (!course || this.reading) {
      return;
    }
    const pace = this.speed * DAY;
    let now = this.at + pace * seconds;
    for (let played = 0; played < AT_ONCE; played++) {
      if (this.next >= course.total) {
        this.end(course);
        return;
      }
      const commit = this.portions.get(Math.floor(this.next / PORTION))?.[this.next % PORTION];
      if (!commit) {
        /* not here yet: time stands still until it is */
        this.readAhead();
        return;
      }
      if (commit.at > now) {
        if (commit.at - now > pace * QUIET) {
          now = commit.at - pace * QUIET;
        }
        break;
      }
      this.scene.play(commit);
      this.next++;
      if (this.next % PORTION === 1) {
        this.readAhead();
      }
      if (played === AT_ONCE - 1) {
        /* more than can be played at once: time goes on from here in the next frame */
        now = commit.at;
      }
    }
    this.at = Math.min(Math.max(now, this.at), course.last);
  }
  /* The end: what branches did beside each other is played as if it were one after the other, so the files may differ a
     little from those there are; they are made the same. */
  private end(course: Course): void {
    this.at = course.last;
    this.playing = false;
    this.tell();
    const turn = this.going;
    this.asks.files().then(
      files => {
        if (turn === this.going && !this.ended) {
          this.scene.hold(files);
          this.unread = course.total;
          void this.learn();
        }
      },
      (error: unknown) => {
        this.says.failed(error);
      },
    );
  }

  private readonly turn = (time: number): void => {
    if (this.ended) {
      return;
    }
    this.frame = requestAnimationFrame(this.turn);
    if (!this.canvas.isConnected || !this.measure()) {
      this.turnedAt = time;
      return;
    }
    this.pace += (Math.min(200, time - this.turnedAt) - this.pace) * 0.1;
    if (!this.playing) {
      [this.pace, this.coarse] = [16, false];
    } else if (this.pace > SLOW) {
      this.coarse = true;
    }
    const seconds = Math.min(0.1, Math.max(0, (time - this.turnedAt) / 1000));
    this.turnedAt = time;
    if (this.playing) {
      this.advance(seconds);
    } else if (time > this.awake && !this.scene.moving && time - this.coloursAt < 700) {
      return;
    }
    this.scene.step(seconds, this.playing && !this.reading);
    this.follow(seconds);
    this.draw(time);
    if (this.playing && time - this.told > 120) {
      this.told = time;
      for (const file of this.scene.latestFiles) {
        this.types.meet(file.type);
      }
      this.tell();
    }
  };
  /* the size of the canvas as it is now; false where it has none, as while its document is not shown */
  private measure(): boolean {
    const { clientWidth: wide, clientHeight: high } = this.canvas;
    const sharp = this.coarse ? 1 : Math.min(3, window.devicePixelRatio || 1);
    if (!wide || !high) {
      return false;
    }
    if (this.canvas.width !== Math.round(wide * sharp) || this.canvas.height !== Math.round(high * sharp)) {
      this.wake();
      this.canvas.width = Math.round(wide * sharp);
      this.canvas.height = Math.round(high * sharp);
      if (this.wide) {
        this.view = {
          ...this.view,
          x: this.view.x + (wide - this.wide) / 2,
          y: this.view.y + (high - this.high) / 2,
        };
      }
    }
    this.wide = wide;
    this.high = high;
    return true;
  }
  private wanted(): Box | undefined {
    const { scene } = this;
    switch (this.mode) {
      case 'manual':
        return undefined;
      case 'track':
        return scene.busy();
      case 'latest':
        return scene.newest();
      case 'person': {
        const person = this.followed();
        return person && scene.around(person);
      }
      case 'all':
        return scene.all();
    }
  }
  /* brings into view what the way of looking wants there, gently, but for the first time, which is at once */
  private follow(seconds: number): void {
    const box = this.scene.files.size ? this.wanted() : undefined;
    if (!box) {
      return;
    }
    const wide = Math.max(box.right - box.left, 40);
    const high = Math.max(box.bottom - box.top, 40);
    const k = Math.min(CLOSEST, (this.wide - this.beside - AROUND * 2) / wide, (this.high - AROUND * 2) / high);
    const to = Math.max(LIMITS.least, k);
    const [x, y] = [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
    /* what is in the middle now goes to the middle of the box */
    const { view } = this;
    const near = this.placed && !stillness() ? 1 - Math.exp(-seconds * (this.mode === 'all' ? 3 : 2.2)) : 1;
    const zoomed = Math.exp(Math.log(view.k) + (Math.log(to) - Math.log(view.k)) * near);
    const middle = (this.wide + this.beside) / 2;
    const middleX = (middle - view.x) / view.k;
    const middleY = (this.high / 2 - view.y) / view.k;
    const toX = middleX + (x - middleX) * near;
    const toY = middleY + (y - middleY) * near;
    this.view = { k: zoomed, x: middle - toX * zoomed, y: this.high / 2 - toY * zoomed };
    this.placed = true;
  }
  private draw(time: number): void {
    const context = this.canvas.getContext('2d');
    if (!context) {
      return;
    }
    /* the colours are read again now and then, as the theme may be another */
    if (!this.colours || time - this.coloursAt > 700) {
      this.colours = new Colours(getComputedStyle(this.canvas));
      this.coloursAt = time;
    }
    const sharp = this.canvas.width / this.wide;
    context.setTransform(sharp, 0, 0, sharp, 0, 0);
    paint(context, {
      scene: this.scene,
      view: this.view,
      wide: this.wide,
      high: this.high,
      sharp,
      types: this.types,
      colours: this.colours,
      names: this.names,
      picked: this.picked,
      by: this.by,
      only: this.only,
    });
  }
}
/* whether a person asked their computer for less movement: then the picture is brought into view at once */
const stillness = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** whether a press that went so far was a click */
export const clicked = still;
