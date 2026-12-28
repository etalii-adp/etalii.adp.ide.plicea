/* Paints one picture of the history: the lines, the files, the people and their names. */
import { type Painting, TAU, colourOfPerson, lettersOf, paintFiles, paintGlow, paintLines, paintStrokes } from './draw';
import type { File, Person } from '../format/scene';

/* Draws the scene on the canvas, for the part of it that the view shows. */
export function paint(context: CanvasRenderingContext2D, painting: Painting): void {
  const { view, wide, high } = painting;
  context.clearRect(0, 0, wide, high);
  const box = {
    left: -view.x / view.k,
    top: -view.y / view.k,
    right: (wide - view.x) / view.k,
    bottom: (high - view.y) / view.k,
  };
  context.save();
  context.translate(view.x, view.y);
  context.scale(view.k, view.k);
  paintLines(context, painting);
  const large = paintFiles(context, painting, box);
  paintGlow(context, painting, box);
  paintStrokes(context, painting);
  paintPicked(context, painting);
  context.restore();
  /* the people come first: no other name is under them or over theirs */
  const people = placed(painting);
  if (painting.names) {
    paintNames(context, painting, large, people.taken);
  }
  paintPeople(context, painting, people.named);
}
/* a part of the canvas a name or a person takes, in pixels of the page */
type Taken = readonly [left: number, top: number, right: number, bottom: number];
const isFree = (taken: readonly Taken[], [left, top, right, bottom]: Taken): boolean =>
  !taken.some(one => left < one[2] && right > one[0] && top < one[3] && bottom > one[1]);

function paintPicked(context: CanvasRenderingContext2D, { picked, view, colours }: Painting): void {
  if (!picked || 'commits' in picked) {
    return;
  }
  const radius = ('drawn' in picked ? picked.drawn : Math.max(picked.room, 6)) + 4 / view.k;
  context.strokeStyle = colours.of('--accent');
  context.lineWidth = 2 / view.k;
  context.beginPath();
  context.arc(picked.x, picked.y, radius, 0, TAU);
  context.stroke();
}

/* the names of the folders and of the large files, the largest first, as far as none is over another */
const NAMES = 90;
function paintNames(
  context: CanvasRenderingContext2D,
  painting: Painting,
  large: readonly File[],
  taken: Taken[],
): void {
  const { scene, view, wide, high, colours } = painting;
  const said = (text: string, x: number, y: number, size: number): void => {
    if (x < 0 || y < 0 || x > wide || y > high || taken.length > NAMES * 1.5) {
      return;
    }
    const half = (text.length * size * 0.56) / 2;
    const mine: Taken = [x - half, y - size * 0.7, x + half, y + size * 0.7];
    if (!isFree(taken, mine)) {
      return;
    }
    taken.push(mine);
    context.font = `${size}px ${colours.of('--ui')}`;
    context.lineWidth = 3;
    context.strokeText(text, x, y);
    context.fillText(text, x, y);
  };
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.strokeStyle = colours.of('--editor');
  context.fillStyle = colours.of('--fg');
  const weight = new Map<string, number>();
  const folders = [...scene.folders.values()].filter(folder => {
    const shown = folder.room * view.k;
    const depth = folder.path ? folder.path.split('/').length : 0;
    const counts = shown + folder.folders.size * 2 + (depth === 1 ? 60 : depth === 2 ? 14 : 0) + folder.heat * 20;
    weight.set(folder.path, counts);
    return folder.path && counts > 24;
  });
  folders.sort((a, b) => (weight.get(b.path) ?? 0) - (weight.get(a.path) ?? 0));
  for (const folder of folders.slice(0, NAMES * 3)) {
    const size = Math.min(15, 11 + folder.room * view.k * 0.02);
    said(folder.name, folder.x * view.k + view.x, folder.y * view.k + view.y, size);
  }
  context.fillStyle = colours.of('--muted');
  for (const file of [...large].sort((a, b) => b.drawn - a.drawn).slice(0, NAMES)) {
    const y = (file.y + file.drawn) * view.k + view.y + 8;
    said(file.name, file.x * view.k + view.x, y, 11);
  }
}

/* the people, as large on the screen however far the picture is zoomed: a disc in their colour with their first
   letters, and their name below it */
const DISC = 12;
/* where the people are, and those there is room for the name of: the selected one, then who did something last */
function placed({ scene, view, picked }: Painting): { taken: Taken[]; named: Person[] } {
  const shown = scene.shown();
  const first = shown.filter(person => person === picked);
  const taken: Taken[] = [];
  const named: Person[] = [];
  for (const person of [...first, ...shown.filter(one => one !== picked)]) {
    const [x, y] = [person.x * view.k + view.x, person.y * view.k + view.y];
    const half = person.name.length * 3.5;
    const name: Taken = [x - half, y + DISC + 2, x + half, y + DISC + 16];
    if (isFree(taken, name)) {
      named.push(person);
      taken.push(name);
    }
    taken.push([x - DISC, y - DISC, x + DISC, y + DISC]);
  }
  return { taken, named };
}
function paintPeople(
  context: CanvasRenderingContext2D,
  { scene, view, colours, picked }: Painting,
  named: readonly Person[],
): void {
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  const place = (person: Person): [number, number] => [person.x * view.k + view.x, person.y * view.k + view.y];
  for (const person of scene.shown().reverse()) {
    const [x, y] = place(person);
    context.globalAlpha = person.seen;
    context.fillStyle = colourOfPerson(person.name, colours.dark);
    context.strokeStyle = colours.of(person === picked ? '--accent' : '--editor');
    context.lineWidth = person === picked ? 3 : 2;
    context.beginPath();
    context.arc(x, y, DISC, 0, TAU);
    context.fill();
    context.stroke();
    context.fillStyle = colours.dark ? 'black' : 'white';
    context.font = `600 11px ${colours.of('--ui')}`;
    context.fillText(lettersOf(person.name), x, y + 0.5);
  }
  /* the names over all of the discs */
  context.strokeStyle = colours.of('--editor');
  context.fillStyle = colours.of('--fg');
  context.lineWidth = 3;
  context.font = `500 12px ${colours.of('--ui')}`;
  for (const person of named) {
    const [x, y] = place(person);
    context.globalAlpha = person.seen;
    context.strokeText(person.name, x, y + DISC + 9);
    context.fillText(person.name, x, y + DISC + 9);
  }
  context.globalAlpha = 1;
}
