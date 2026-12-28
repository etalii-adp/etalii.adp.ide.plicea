/* What a person chooses while the history plays: speed, place, colours and view. */
import { Scene } from '../../format/scene-class';
import { type Colours, Types } from '../draw';
import {
  type ColouredBy,
  type Commit,
  type Course,
  PORTION,
  STRETCH,
  type Touched,
  beginningOf,
  indexAt,
  speedFor,
} from '../../format/history';
import { type Asks, BEFORE, LIMITS, type Mode, SLOW, type Says } from '../stage';
import type { Person, Thing } from '../../format/scene';
import { type PlaneView, zoomedAround } from '../../../../../../core/client/portal/tool/kit';

/** What a person chooses while the history plays: speed, place, colours and view. */
export abstract class PlayerControls {
  protected abstract measure(): boolean;
  protected abstract advance(seconds: number): void;
  protected abstract follow(seconds: number): void;
  protected abstract draw(time: number): void;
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
  protected next = 0;
  protected readonly portions = new Map<number, Commit[]>();
  private readonly coming = new Set<number>();
  /* Who changed the files last before what was played is read from the newest commit back, only where a person wants to
     see it: how many commits are left to read, a count that ends an earlier reading, and what was read already. */
  protected unread = 0;
  private lesson = 0;
  private readonly stretches = new Map<number, Touched>();
  /* counts the moments gone to: what was read for an earlier one is let go of */
  protected going = 0;
  private frame = 0;
  private turnedAt = 0;
  protected wide = 0;
  protected high = 0;
  protected placed = false;
  protected colours: Colours | undefined;
  protected coloursAt = 0;
  private told = 0;
  /* until when the picture is drawn while nothing plays: what stands still is not drawn sixty times a second */
  private awake = 0;
  protected ended = false;
  /* how long a frame takes while it plays, in milliseconds: where a computer draws a large repository slowly it is
     drawn less sharply until it is paused */
  private pace = 16;
  protected coarse = false;
  protected readonly canvas: HTMLCanvasElement;
  protected readonly asks: Asks;
  protected readonly says: Says;
  constructor(canvas: HTMLCanvasElement, asks: Asks, says: Says) {
    this.canvas = canvas;
    this.asks = asks;
    this.says = says;
  }
  protected tell(): void {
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
  protected async learn(): Promise<void> {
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
  protected readAhead(): void {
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
}
