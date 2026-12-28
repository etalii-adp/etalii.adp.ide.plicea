/* The History view of a Git repository: its folders and files as a graph in which nobody places anything, the people who
   work on it, and below it the timeline, Play and Pause, how fast time goes and how the picture is looked at. What the
   view does is worked out here (useHistory), over the player (stage.ts); opened.tsx draws what is around the picture.

   How a person looks at it (the way of looking, the speed, what the files are coloured by, the names and the legend) is kept in this browser alone, for
   each repository; nothing is written into the project. */
import { MODES, type Mode } from './stage';
import { type ColouredBy, type Commit, type Course, SPEEDS, dayOf, sizeOf } from '../format/history';
import type { Item, PropSheet, ToolHost, keyScope } from '../../../../../core/client/portal/tool/kit';
import type { Player } from './player';
import { colourOfPerson, groupOf } from './draw';
import { File, type Folder, Person, type Thing } from '../format/scene';

/** how many bars the picture of the timeline has */
export const BARS = 240;
/* the room the legend takes at the left of the picture, in pixels */
export const LEGEND = 212;
/* how many types of files, or contributors, the legend names */
const LISTED = 12;

export interface Look {
  readonly mode: Mode;
  readonly speed: number;
  readonly names: boolean;
  readonly legend: boolean;
  readonly by: ColouredBy;
}
const DEFAULT_LOOK: Look = { mode: 'all', speed: 0, names: true, legend: true, by: 'type' };
export const lookOf = (host: ToolHost, item: Item): Look => {
  const kept = host.shell.looked(`git-history:${item.id}`) as Partial<Look> | undefined;
  return {
    /* a picture that was moved by hand is another the next time, so it begins with all of it */
    mode: MODES.some(one => one.mode === kept?.mode) && kept?.mode && kept.mode !== 'manual' ? kept.mode : 'all',
    speed: SPEEDS.some(one => one.days === kept?.speed) && kept?.speed ? kept.speed : DEFAULT_LOOK.speed,
    names: kept?.names ?? DEFAULT_LOOK.names,
    legend: kept?.legend ?? DEFAULT_LOOK.legend,
    by: kept?.by === 'person' ? 'person' : 'type',
  };
};

/** What the files can be coloured by. */
export const COLOURED: ReadonlyArray<{ by: ColouredBy; label: string; does: string }> = [
  { by: 'type', label: 'File type', does: 'Colour by File Type' },
  { by: 'person', label: 'Last changed by', does: 'Colour by Last Contributor' },
];
/** A type of files, or a contributor who changed files last, as the legend names it. */
export interface Row {
  readonly name: string;
  readonly count: number;
  /* its colour, as a style says it */
  readonly colour: string;
}
/** The legend: its rows, and how many files are of none of them, for one reason or another. */
export interface Legend {
  readonly rows: readonly Row[];
  readonly others: number;
  readonly unknown: number;
  /* whether what is not known yet is being read */
  readonly learning: boolean;
}
/** What the template draws. */
export interface HistoryView {
  readonly canvas: { current: HTMLCanvasElement | null };
  readonly keys: ReturnType<typeof keyScope>;
  readonly course: Course | undefined;
  readonly refused: string | undefined;
  readonly reading: boolean;
  readonly playing: boolean;
  readonly atEnd: boolean;
  readonly day: string;
  /* where the moment that shows is on the timeline, from 0 to 1000 */
  readonly place: number;
  readonly bars: readonly number[];
  readonly speed: number;
  readonly mode: Mode;
  readonly by: ColouredBy;
  /* nothing where a person does not want to see it */
  readonly legend: Legend | undefined;
  readonly files: number;
  readonly latest: Commit | undefined;
  /* what the picture is, for who does not see it */
  readonly said: string;
  toggle: () => void;
  /* goes to a place of the timeline: shown at once, and read once the hand rests */
  slide: (place: number) => void;
  setSpeed: (days: number) => void;
  look: (mode: Mode) => void;
  colourBy: (by: ColouredBy) => void;
  only: (group: string | undefined) => void;
  zoom: (factor: number) => void;
  press: (event: PointerEvent) => void;
  over: (event: PointerEvent) => void;
  wheel: (event: WheelEvent) => void;
  menu: (event: MouseEvent) => void;
  double: (event: MouseEvent) => void;
}

export const PLACES = 1000;
/* how long the hand rests on the timeline before the files of that moment are read, in ms */
export const RESTS = 140;

/* the groups of the files there are now, those of the most files first */
export function legendOf(player: Player): Legend {
  const { by, dark, learning, scene, types } = player;
  const counts = new Map<string, number>();
  for (const file of scene.files.values()) {
    const group = groupOf(file, by);
    counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  const unknown = by === 'person' ? (counts.get('') ?? 0) : 0;
  const rows = [...counts]
    /* a type without a colour of its own is one of the others, and so is a file nobody is known of */
    .filter(([group]) => (by === 'person' ? group : types.colour(group) !== '--dim'))
    .map(([name, count]) => ({
      name,
      count,
      colour: by === 'person' ? colourOfPerson(name, dark) : `var(${types.colour(name)})`,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, LISTED);
  const listed = rows.reduce((sum, row) => sum + row.count, 0);
  return { rows, others: scene.files.size - listed - unknown, unknown, learning };
}

/* what the Properties say of someone, a file or a folder of the picture */
export function sheetOf(thing: Thing): PropSheet {
  if (thing instanceof Person) {
    const { added, modified, deleted } = thing.changed;
    return {
      icon: 'user',
      title: thing.name,
      subtitle: 'Contributor',
      groups: [
        [
          'Seen since the history was taken up',
          [
            ['Commits', String(thing.commits)],
            ['Files added', String(added)],
            ['Files changed', String(modified)],
            ['Files deleted', String(deleted)],
          ],
        ],
        thing.last && lastOf(thing.last),
      ],
    };
  }
  if (thing instanceof File) {
    return {
      icon: 'file',
      title: thing.name,
      subtitle: 'File of the repository',
      groups: [
        [
          'File',
          [
            ['Path', thing.path],
            ['Size', thing.size ? sizeOf(thing.size) : 'Empty or not known'],
            ['Last changed by', thing.touchedBy ?? 'Not known'],
            ['Changes seen', String(thing.changes)],
          ],
        ],
        thing.last && lastOf(thing.last),
      ],
    };
  }
  const { count, size } = filesIn(thing);
  return {
    icon: 'folder',
    title: thing.name || 'Root folder',
    subtitle: 'Folder of the repository',
    groups: [
      [
        'Folder',
        [
          ['Path', thing.path || '/'],
          ['Files, with those of its folders', String(count)],
          ['Size', sizeOf(size)],
        ],
      ],
    ],
  };
}
const lastOf = (commit: Commit): [string, Array<[string, string]>] => [
  'Last change seen',
  [
    ['By', commit.author],
    ['On', dayOf(commit.at)],
    ['Commit', commit.hash.slice(0, 10)],
    ['Message', commit.subject],
  ],
];
function filesIn(folder: Folder): { count: number; size: number } {
  let [count, size] = [folder.files.size, 0];
  for (const file of folder.files) {
    size += file.size;
  }
  for (const inner of folder.folders) {
    const of = filesIn(inner);
    count += of.count;
    size += of.size;
  }
  return { count, size };
}
