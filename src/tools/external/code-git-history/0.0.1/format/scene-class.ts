/* The scene of a repository at a moment of its history: its folders, its files and the people who change them. */
import { type Box, GLOW, type Person, STAYS, STROKE, type Thing, nothing, reach } from './scene';
import { nth } from '../../../../../core/platform/present';
import { SceneContent } from './scene/scene-content';

/* Everything that is drawn at one moment of the history: the folders, files, people and the strokes between them. */
export class Scene extends SceneContent {
  /** Lets time go by, in seconds: the movement always, and what fades only while the history plays. */
  step(seconds: number, playing: boolean): void {
    this.pack();
    this.forces.step(this.placed, seconds);
    const near = 1 - Math.exp(-seconds * 6);
    for (const file of this.files.values()) {
      file.dx += (file.toX - file.dx) * near;
      file.dy += (file.toY - file.dy) * near;
      file.drawn += (file.radius - file.drawn) * near;
      if (playing && file.heat) {
        file.heat = Math.max(0, file.heat - seconds / GLOW);
      }
    }
    for (const file of this.leaving) {
      file.drawn -= file.drawn * (1 - Math.exp(-seconds * 3.5));
      file.heat = Math.max(0, file.heat - seconds / GLOW);
      if (file.drawn < 0.3) {
        this.leaving.delete(file);
      }
    }
    if (playing) {
      for (const folder of this.folders.values()) {
        folder.heat = Math.max(0, folder.heat - seconds / GLOW);
      }
      for (const stroke of this.strokes) {
        stroke.left -= seconds / STROKE;
      }
      this.strokes = this.strokes.filter(stroke => stroke.left > 0);
    }
    this.fly(seconds, playing);
  }
  private fly(seconds: number, playing: boolean): void {
    const here = this.shown();
    for (const person of here) {
      if (playing) {
        person.idle += seconds;
      }
      const going = person.idle > STAYS;
      person.seen += ((going ? 0 : 1) - person.seen) * (1 - Math.exp(-seconds * (going ? 1.5 : 6)));
      this.aim(person);
    }
    /* people keep apart, so that each is seen */
    for (let one = 0; one < here.length; one++) {
      for (let other = one + 1; other < here.length; other++) {
        const [a, b] = [nth(here, one), nth(here, other)];
        const dx = a.toX - b.toX || (one - other) * 0.01;
        const dy = a.toY - b.toY || 0.01;
        const far = Math.hypot(dx, dy);
        if (far < 46) {
          const out = (46 - far) / far / 2;
          a.toX += dx * out;
          a.toY += dy * out;
          b.toX -= dx * out;
          b.toY -= dy * out;
        }
      }
    }
    /* a spring that hardly swings: someone flies to where they work and slows down there */
    const steps = Math.max(1, Math.ceil(seconds / 0.02));
    const part = seconds / steps;
    for (const person of here) {
      for (let step = 0; step < steps; step++) {
        person.vx += ((person.toX - person.x) * 26 - person.vx * 8.5) * part;
        person.vy += ((person.toY - person.y) * 26 - person.vy * 8.5) * part;
        person.x += person.vx * part;
        person.y += person.vy * part;
      }
    }
  }
  /** The room everything takes. */
  all(): Box {
    const box = nothing();
    for (const folder of this.folders.values()) {
      reach(box, folder.x, folder.y, folder.room);
    }
    return box;
  }
  /** The room of what is happening: the people who work now, and the files they work on. */
  busy(): Box | undefined {
    const box = nothing();
    for (const person of this.shown()) {
      if (person.idle > 2.5) {
        continue;
      }
      reach(box, person.x, person.y, 20);
      for (const file of person.at) {
        if (file.heat > 0.35) {
          reach(box, file.x, file.y, file.radius + 6);
        }
      }
    }
    return box.left < box.right ? box : this.newest();
  }
  /** The room of the last commit: its files, and who wrote it. */
  newest(): Box | undefined {
    const box = nothing();
    for (const file of this.latestFiles) {
      reach(box, file.x, file.y, Math.max(file.radius, 4) + 6);
    }
    const by = this.latestFiles[0]?.by;
    if (by) {
      reach(box, by.x, by.y, 20);
    }
    return box.left < box.right ? box : undefined;
  }
  /** The room around someone, with the files they worked on last. */
  around(person: Person): Box {
    const box = nothing();
    reach(box, person.x, person.y, 60);
    for (const file of person.at.slice(0, 8)) {
      reach(box, file.x, file.y, file.radius + 6);
    }
    return box;
  }
  /** What is at a place, with so much more around it that counts as it: someone, else a file, else a folder. */
  at(x: number, y: number, slack: number): Thing | undefined {
    const person = this.shown().find(one => one.seen > 0.3 && Math.hypot(one.x - x, one.y - y) < slack * 3.5);
    if (person) {
      return person;
    }
    let [nearest, far]: [Thing | undefined, number] = [undefined, slack];
    for (const folder of this.folders.values()) {
      const [dx, dy] = [x - folder.x, y - folder.y];
      const reach = folder.room + slack;
      if (dx * dx + dy * dy > reach * reach) {
        continue;
      }
      for (const file of folder.files) {
        const beyond = Math.hypot(file.x - x, file.y - y) - file.drawn;
        if (beyond < far) {
          [nearest, far] = [file, beyond];
        }
      }
      if (!nearest && dx * dx + dy * dy < slack * slack * 2) {
        nearest = folder;
      }
    }
    return nearest;
  }
}
