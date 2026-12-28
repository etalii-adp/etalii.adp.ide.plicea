/* How the picture of a repository is painted on a canvas: the lines between the folders, the files in the colours of
   their types, the glow of those that changed in the colour of who changed them, the strokes to what someone does, the
   people, and the names there is room for. Files are painted colour after colour and what lies outside the canvas is
   left out, so that tens of thousands of them are painted many times a second. */
import type { Change, ColouredBy } from '../format/history';
import { type File, type Thing, hashOf } from '../format/scene';
import type { Scene } from '../format/scene-class';
import type { PlaneView } from '../../../../../core/client/portal/tool/kit';
import { nth } from '../../../../../core/platform/present';

/* the colours of the types of files, by the names the IDE has them under, for the types there are most files of */
const TYPE_COLOURS = [
  '--blue',
  '--green',
  '--orange',
  '--purple',
  '--teal',
  '--yellow',
  '--pink',
  '--lime',
  '--cyan',
  '--brown',
  '--indigo',
  '--amber',
] as const;
const CHANGE_COLOURS: Readonly<Record<Change, string>> = {
  added: '--green',
  modified: '--yellow',
  deleted: '--red',
};
export const TAU = Math.PI * 2;

/** The colours of the types of the files of a repository: a colour each for the types there are most files of, and one
    for all others. A type keeps the colour it was given. */
export class Types {
  private readonly given = new Map<string, string>();
  colour(type: string): string {
    return this.given.get(type) ?? '--dim';
  }
  /* gives the types of these files a colour, those of the most files first, for as long as there are any left */
  learn(files: Iterable<File>): void {
    const counts = new Map<string, number>();
    for (const { type } of files) {
      counts.set(type, (counts.get(type) ?? 0) + 1);
    }
    for (const [type] of [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
      this.meet(type);
    }
  }
  meet(type: string): void {
    if (!this.given.has(type) && this.given.size < TYPE_COLOURS.length) {
      this.given.set(type, nth(TYPE_COLOURS, this.given.size));
    }
  }
}

/** The colour of a person, always the same for a name. */
export function colourOfPerson(name: string, dark: boolean): string {
  const hash = hashOf(name);
  return `hsl(${hash % 360} ${62 + ((hash >>> 9) % 24)}% ${(dark ? 62 : 42) + ((hash >>> 14) % 10)}%)`;
}
/** The first letters of someone's name, one or two. */
export function lettersOf(name: string): string {
  const words = name.split(/[\s._-]+/).filter(Boolean);
  const letters = [nth(words, 0), words.length > 1 ? nth(words, words.length - 1) : ''].map(
    word => Array.from(word)[0] ?? '',
  );
  return letters.join('').toUpperCase() || '?';
}

/** What a file is coloured by, as its row of the legend names it; nothing where that is not known. */
export const groupOf = (file: File, by: ColouredBy): string => (by === 'type' ? file.type : (file.touchedBy ?? ''));

/** The colours of the page as they are now, by their names. */
export class Colours {
  private readonly read = new Map<string, string>();
  private readonly people = new Map<string, string>();
  readonly dark: boolean;
  private readonly style: CSSStyleDeclaration;
  constructor(style: CSSStyleDeclaration) {
    this.style = style;
    this.dark = style.colorScheme !== 'light';
  }
  of(name: string): string {
    let colour = this.read.get(name);
    if (colour === undefined) {
      colour = this.style.getPropertyValue(name).trim() || 'gray';
      this.read.set(name, colour);
    }
    return colour;
  }
  person(name: string): string {
    let colour = this.people.get(name);
    if (colour === undefined) {
      colour = colourOfPerson(name, this.dark);
      this.people.set(name, colour);
    }
    return colour;
  }
}

/* Discs in the colours of the files, drawn once in a few sizes and copied from there: tens of thousands of small copies
   are painted many times faster than one path of as many circles. */
const SIZES = [4, 8, 16, 32, 64] as const;
const discs = new Map<string, HTMLCanvasElement>();
/* how many are kept: a repository can have thousands of people with a colour each */
const DISCS = 4000;
function discOf(colour: string, pixels: number): HTMLCanvasElement {
  const size = SIZES.find(one => one >= pixels) ?? nth(SIZES, SIZES.length - 1);
  const key = `${colour} ${size}`;
  let disc = discs.get(key);
  if (!disc) {
    disc = document.createElement('canvas');
    disc.width = disc.height = size;
    const context = disc.getContext('2d');
    if (context) {
      context.fillStyle = colour;
      context.beginPath();
      context.arc(size / 2, size / 2, size / 2, 0, TAU);
      context.fill();
    }
    if (discs.size >= DISCS) {
      discs.clear();
    }
    discs.set(key, disc);
  }
  return disc;
}

export interface Painting {
  readonly scene: Scene;
  readonly view: PlaneView;
  /* how large the canvas is, in pixels of the page */
  readonly wide: number;
  readonly high: number;
  /* how many pixels of the screen one of the page is */
  readonly sharp: number;
  readonly types: Types;
  readonly colours: Colours;
  readonly names: boolean;
  readonly picked: Thing | undefined;
  /* what the files are coloured by, and the group of them that stands out, where one is pointed at in the legend */
  readonly by: ColouredBy;
  readonly only: string | undefined;
}
type Box = Readonly<Record<'left' | 'top' | 'right' | 'bottom', number>>;

/* a line from a folder to the one it is in, bent a little to where that one came from, as a branch grows */
export function paintLines(context: CanvasRenderingContext2D, { scene, view, colours }: Painting): void {
  const line = (heated: boolean): void => {
    context.beginPath();
    for (const folder of scene.folders.values()) {
      const parent = folder.parent;
      if (!parent || (heated && folder.heat < 0.05)) {
        continue;
      }
      const from = parent.parent ?? parent;
      const bend = 0.18;
      context.moveTo(parent.x, parent.y);
      context.quadraticCurveTo(
        (parent.x + folder.x) / 2 + (parent.x - from.x) * bend,
        (parent.y + folder.y) / 2 + (parent.y - from.y) * bend,
        folder.x,
        folder.y,
      );
    }
    context.stroke();
  };
  context.lineWidth = Math.max(1.2, 1 / view.k);
  context.strokeStyle = colours.of('--ctl');
  context.globalAlpha = 0.8;
  line(false);
  context.lineWidth = Math.max(1.8, 1.4 / view.k);
  context.strokeStyle = colours.of('--accent');
  context.globalAlpha = 0.55;
  line(true);
  context.globalAlpha = 1;
}

/* the files, colour after colour; answers those that are large enough for their names */
export function paintFiles(context: CanvasRenderingContext2D, painting: Painting, box: Box): File[] {
  const { scene, view, types, colours, by, only } = painting;
  const byColour = new Map<string, File[]>();
  const large: File[] = [];
  const put = (file: File): void => {
    const group = groupOf(file, by);
    const colour =
      only !== undefined && group !== only
        ? ''
        : by === 'person' && group
          ? colours.person(group)
          : colours.of(by === 'person' ? '--dim' : types.colour(group));
    const list = byColour.get(colour);
    if (list) {
      list.push(file);
    } else {
      byColour.set(colour, [file]);
    }
    if (file.drawn * view.k > 11) {
      large.push(file);
    }
  };
  for (const folder of scene.folders.values()) {
    const { x, y, room } = folder;
    if (x + room < box.left || x - room > box.right || y + room < box.top || y - room > box.bottom) {
      continue;
    }
    folder.files.forEach(put);
  }
  scene.leaving.forEach(put);
  /* smaller than a pixel a file is a dot all the same */
  const dot = 0.55 / view.k;
  /* how many pixels of the screen one of the picture is */
  const scale = view.k * painting.sharp;
  for (const [colour, files] of byColour) {
    const paint = colour || colours.of('--ctl');
    context.fillStyle = paint;
    context.globalAlpha = colour ? 1 : 0.35;
    context.beginPath();
    for (const file of files) {
      const { x, y } = file;
      const radius = Math.max(dot, file.drawn);
      const pixels = radius * 2 * scale;
      if (pixels > nth(SIZES, SIZES.length - 1)) {
        context.moveTo(x + radius, y);
        context.arc(x, y, radius, 0, TAU);
      } else if (x + radius > box.left && x - radius < box.right && y + radius > box.top && y - radius < box.bottom) {
        context.drawImage(discOf(paint, pixels), x - radius, y - radius, radius * 2, radius * 2);
      }
    }
    context.fill();
  }
  context.globalAlpha = 1;
  return large;
}

/* a file that changed glows in the colour of who changed it, and has a ring of it, for as long as it is news */
export function paintGlow(context: CanvasRenderingContext2D, { scene, view, colours }: Painting, box: Box): void {
  const least = 1 / view.k;
  const glow = (file: File): void => {
    if (file.heat <= 0.02 || !file.by) {
      return;
    }
    const { x, y } = file;
    const radius = Math.max(file.drawn, 1.6 * least);
    /* a file that is a dot glows a little, so that a thousand of them leave the picture to be seen */
    const around = radius * 1.5 + Math.min(9, 2 + radius * view.k) * least;
    if (x + around < box.left || x - around > box.right || y + around < box.top || y - around > box.bottom) {
      return;
    }
    context.globalAlpha = Math.min(1, file.heat * 1.3) * 0.3;
    context.fillStyle = colourOfPerson(file.by.name, colours.dark);
    context.beginPath();
    context.arc(x, y, around, 0, TAU);
    context.fill();
    context.globalAlpha = Math.min(1, file.heat * 1.6);
    context.strokeStyle = context.fillStyle;
    context.lineWidth = 2 * least;
    context.beginPath();
    context.arc(x, y, radius + 1.5 * least, 0, TAU);
    context.stroke();
  };
  for (const folder of scene.folders.values()) {
    if (folder.heat > 0.02) {
      folder.files.forEach(glow);
    }
  }
  scene.leaving.forEach(glow);
  context.globalAlpha = 1;
}

/* what someone does: a beam from them to the file, green where it is made, yellow where it is changed and red where it
   is taken away */
export function paintStrokes(context: CanvasRenderingContext2D, { scene, view, colours }: Painting): void {
  for (const { by, file, change, left } of scene.strokes) {
    const { x, y } = file;
    const far = Math.hypot(x - by.x, y - by.y) || 1;
    const wide = Math.max(Math.min(file.drawn * 0.6, 5 / view.k), 2 / view.k);
    const [acrossX, acrossY] = [(-(y - by.y) / far) * wide, ((x - by.x) / far) * wide];
    context.fillStyle = colours.of(CHANGE_COLOURS[change]);
    context.globalAlpha = left * 0.38;
    context.beginPath();
    context.moveTo(by.x, by.y);
    context.lineTo(x + acrossX, y + acrossY);
    context.lineTo(x - acrossX, y - acrossY);
    context.fill();
  }
  context.globalAlpha = 1;
}
