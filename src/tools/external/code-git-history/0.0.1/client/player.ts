/* Plays the history of a repository on a canvas: the clock, the camera and the people. */
import { Colours } from './draw';
import { type Course, DAY, PORTION } from '../format/history';
import { AROUND, AT_ONCE, CLOSEST, LIMITS, QUIET, stillness } from './stage';
import type { Box } from '../format/scene';
import { paint } from './paint';
import { PlayerControls } from './player/player-controls';

/* Plays the history: moves the scene from commit to commit as time passes, and skips the quiet times. */
export class Player extends PlayerControls {
  protected override advance(seconds: number): void {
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
  /* the size of the canvas as it is now; false where it has none, as while its document is not shown */
  protected override measure(): boolean {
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
  protected override follow(seconds: number): void {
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
  protected override draw(time: number): void {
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
