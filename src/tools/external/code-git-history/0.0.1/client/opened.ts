/* The History view of a Git repository: its folders and files as a graph in which nobody places anything, the people who
   work on it, and below it the timeline, Play and Pause, how fast time goes and how the picture is looked at. What the
   view does is worked out here (useHistory), over the player (stage.ts); opened.tsx draws what is around the picture.

   How a person looks at it (the way of looking, the speed, the names and the legend) is kept in this browser alone, for
   each repository; nothing is written into the project. */
import { h, type VNode } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  besideEverything,
  draw,
  keyScope,
  menuAfterPress,
  moveButton,
  wheelTurn,
  type Item,
  type KeyScope,
  type MenuEntry,
  type PropSheet,
  type Tool,
  type ToolHost,
} from '../../../../../core/client/common/tool/kit';
import { busyness, dayOf, sizeOf, speedFor, SPEEDS, type Commit, type Course, type SizedFile } from '../model/history';
import { File, Person, type Folder, type Thing } from '../model/scene';
import { clicked, MODES, Player, type Mode } from './stage';

/** how many bars the picture of the timeline has */
export const BARS = 240;
/* the room the legend takes at the left of the picture, in pixels */
const LEGEND = 140;
/* how many types of files the legend names */
const LISTED = 12;

interface Look {
  readonly mode: Mode;
  readonly speed: number;
  readonly names: boolean;
  readonly legend: boolean;
}
const DEFAULT_LOOK: Look = { mode: 'all', speed: 0, names: true, legend: true };
const lookOf = (host: ToolHost, item: Item): Look => {
  const kept = host.shell.looked(`git-history:${item.id}`) as Partial<Look> | undefined;
  return {
    /* a picture that was moved by hand is another the next time, so it begins with all of it */
    mode: MODES.some(one => one.mode === kept?.mode) && kept?.mode && kept.mode !== 'manual' ? kept.mode : 'all',
    speed: SPEEDS.some(one => one.days === kept?.speed) && kept?.speed ? kept.speed : DEFAULT_LOOK.speed,
    names: kept?.names ?? DEFAULT_LOOK.names,
    legend: kept?.legend ?? DEFAULT_LOOK.legend,
  };
};

/** A type of files as the legend names it. */
export interface Typed {
  readonly type: string;
  readonly count: number;
  /* the name of its colour among those of the page */
  readonly colour: string;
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
  readonly legend: boolean;
  readonly types: readonly Typed[];
  readonly files: number;
  readonly latest: Commit | undefined;
  /* what the picture is, for who does not see it */
  readonly said: string;
  toggle: () => void;
  /* goes to a place of the timeline: shown at once, and read once the hand rests */
  slide: (place: number) => void;
  setSpeed: (days: number) => void;
  look: (mode: Mode) => void;
  only: (type: string | undefined) => void;
  zoom: (factor: number) => void;
  press: (event: PointerEvent) => void;
  over: (event: PointerEvent) => void;
  wheel: (event: WheelEvent) => void;
  menu: (event: MouseEvent) => void;
  double: (event: MouseEvent) => void;
}

const PLACES = 1000;
/* how long the hand rests on the timeline before the files of that moment are read, in ms */
const RESTS = 140;

/** Works out what the view shows and does. */
export function useHistory({ item, host }: { item: Item; host: ToolHost }): HistoryView {
  const [, tick] = useState(0);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const player = useRef<Player | null>(null);
  const [refused, refuse] = useState<string>();
  const [sliding, setSliding] = useState<number>();
  const resting = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sheet = useRef<PropSheet | null>(null);
  const [legend, setLegend] = useState(() => lookOf(host, item).legend);

  useEffect(() => {
    if (!canvas.current) {
      return undefined;
    }
    const look = lookOf(host, item);
    const made = new Player(
      canvas.current,
      {
        course: () => host.service.call<Course>(item, 'history'),
        commits: (from, count) => host.service.call<Commit[]>(item, 'historyCommits', { from, count }),
        files: at => host.service.call<SizedFile[]>(item, 'historyFiles', at === undefined ? {} : { at }),
      },
      {
        changed: () => {
          tick(n => n + 1);
        },
        failed: error => {
          const words = error instanceof Error ? error.message : String(error);
          /* a history that cannot be read at all is said in its place, and anything after that in the Problems */
          if (made.course) {
            host.problems.failed(item, `The history could not be read on: ${words}`);
          } else {
            refuse(words);
          }
        },
      },
    );
    made.mode = look.mode;
    made.speed = look.speed;
    made.names = look.names;
    made.beside = look.legend ? LEGEND : 0;
    player.current = made;
    void made.open();
    return () => {
      made.close();
      clearTimeout(resting.current);
      host.properties.uninspect(sheet.current);
      player.current = null;
    };
  }, [item.id]);

  const now = player.current;
  const keep = (change: Partial<Look>): void => {
    host.shell.look(`git-history:${item.id}`, { ...lookOf(host, item), ...change });
  };
  const course = now?.course;
  const span = course ? Math.max(1, course.last - course.first) : 1;
  const inspect = (thing: Thing | undefined): void => {
    now?.pick(thing);
    host.properties.uninspect(sheet.current);
    sheet.current = thing ? sheetOf(thing) : null;
    if (thing && sheet.current) {
      host.properties.inspect(sheet.current, () => (sheet.current = sheetOf(thing)));
    }
  };
  const look = (mode: Mode): void => {
    now?.look(mode);
    keep({ mode });
  };
  const goTo = (place: number): void => {
    if (course && now) {
      void now.goTo(course.first + (span * place) / PLACES);
    }
  };
  const slide = (place: number): void => {
    setSliding(place);
    clearTimeout(resting.current);
    resting.current = setTimeout(() => {
      setSliding(undefined);
      goTo(place);
    }, RESTS);
  };
  /* a history of one moment is all behind it */
  const place =
    sliding ?? (course && now ? (now.at >= course.last ? PLACES : ((now.at - course.first) / span) * PLACES) : 0);
  const step = (by: number): void => {
    slide(Math.min(PLACES, Math.max(0, place + by)));
  };
  const at = (event: MouseEvent): [x: number, y: number] => {
    const room = canvas.current?.getBoundingClientRect();
    return [event.clientX - (room?.left ?? 0), event.clientY - (room?.top ?? 0)];
  };

  const press = (event: PointerEvent): void => {
    const element = canvas.current;
    if (!now || !element || (event.button !== 0 && event.button !== moveButton())) {
      return;
    }
    element.focus({ preventScroll: true });
    const thing = now.under(...at(event));
    if (!thing) {
      besideEverything(event, () => {
        inspect(undefined);
      });
    }
    /* there is nothing to frame here, so the left button moves the picture as well, also from a file or a folder:
       nobody gives those another place */
    const menued = menuAfterPress(event);
    let [x, y, moved] = [event.clientX, event.clientY, false];
    const [fromX, fromY] = [x, y];
    const move = (to: PointerEvent): void => {
      moved ||= !clicked(to.clientX - fromX, to.clientY - fromY);
      if (moved) {
        now.move(to.clientX - x, to.clientY - y);
        [x, y] = [to.clientX, to.clientY];
      }
    };
    const stop = (): void => {
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', up);
      element.classList.remove('moving');
    };
    const up = (): void => {
      stop();
      menued(moved);
      if (!moved && thing && event.button === 0) {
        inspect(thing);
      }
    };
    element.setPointerCapture(event.pointerId);
    element.classList.add('moving');
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);
  };
  const wheel = (event: WheelEvent): void => {
    event.preventDefault();
    const turn = wheelTurn(event);
    if (turn.does === 'move') {
      now?.move(turn.dx, turn.dy);
    } else if (turn.does === 'zoom') {
      now?.zoom(turn.factor, ...at(event));
    }
  };
  /* the file of the project a file of the picture is, where it is one that is still there */
  const itemOf = (thing: Thing | undefined): Item | undefined =>
    thing instanceof File && !thing.gone ? host.hierarchy.byPath(item, thing.path) : undefined;
  const menu = (event: MouseEvent): void => {
    event.preventDefault();
    if (!now) {
      return;
    }
    const thing = event.detail || event.button ? now.under(...at(event)) : undefined;
    const file = itemOf(thing);
    const entries: MenuEntry[] = [
      file && {
        label: 'Open',
        icon: 'file',
        action: () => {
          host.shell.openDoc(file);
        },
      },
      thing instanceof Person && {
        label: 'Follow Contributor',
        icon: 'user',
        action: () => {
          inspect(thing);
          look('person');
        },
      },
      (file ?? thing instanceof Person) && '-',
      {
        label: now.playing ? 'Pause' : 'Play',
        icon: now.playing ? 'pause' : 'play',
        shortcut: 'Space',
        action: () => {
          now.toggle();
        },
      },
      '-',
      ...MODES.map(one => ({
        label: one.label,
        icon: one.icon,
        checked: now.mode === one.mode,
        action: () => {
          look(one.mode);
        },
      })),
      '-',
      {
        label: 'Names',
        checked: now.names,
        action: () => {
          now.names = !now.names;
          now.wake();
          keep({ names: now.names });
        },
      },
      {
        label: 'File Types',
        checked: legend,
        action: () => {
          setLegend(!legend);
          if (now) {
            now.beside = legend ? 0 : LEGEND;
          }
          keep({ legend: !legend });
        },
      },
    ];
    host.shell.menu(entries, event.clientX, event.clientY);
  };
  const keys: KeyScope = {
    keys: event => {
      if (!now || event.ctrlKey || event.metaKey || event.altKey) {
        return false;
      }
      switch (event.key) {
        case ' ':
          now.toggle();
          return true;
        case 'ArrowLeft':
          step(event.shiftKey ? -50 : -10);
          return true;
        case 'ArrowRight':
          step(event.shiftKey ? 50 : 10);
          return true;
        case 'Home':
          slide(0);
          return true;
        case 'End':
          slide(PLACES);
          return true;
        case '+':
        case '=':
          now.zoom(1.2);
          return true;
        case '-':
          now.zoom(1 / 1.2);
          return true;
        case 'Escape':
          if (!now.picked) {
            return false;
          }
          inspect(undefined);
          return true;
        default:
          return false;
      }
    },
  };

  const bars = useMemo(() => (course ? busyness(course, BARS) : []), [course]);
  const shownAt = course && sliding !== undefined ? course.first + (span * sliding) / PLACES : (now?.at ?? 0);
  const files = now?.scene.files.size ?? 0;
  const atEnd = !!course && !!now && now.at >= course.last;
  const day = course?.total ? dayOf(shownAt) : '';
  return {
    canvas,
    keys: keyScope(keys),
    course,
    refused:
      refused ?? (course && !course.total ? 'There is no commit here yet, so there is no history to show.' : undefined),
    reading: !refused && (now?.reading ?? true),
    playing: !!now?.playing,
    atEnd,
    day,
    place,
    bars,
    speed: now?.speed ?? 0,
    mode: now?.mode ?? 'all',
    legend,
    types: now && legend ? typesOf(now) : [],
    files,
    latest: now?.scene.latest,
    said: day ? `The files of ${item.name} on ${day}: ${files} files` : `The history of ${item.name}`,
    toggle: () => now?.toggle(),
    slide,
    setSpeed: days => {
      if (now) {
        now.speed = days;
        now.wake();
        keep({ speed: days === (course && speedFor(course)) ? 0 : days });
        tick(n => n + 1);
      }
    },
    look,
    only: type => {
      if (now) {
        now.only = type;
        now.wake();
      }
    },
    zoom: factor => now?.zoom(factor),
    press,
    over: event => {
      if (now && canvas.current && !event.buttons) {
        canvas.current.style.cursor = now.under(...at(event)) ? 'pointer' : '';
      }
    },
    wheel,
    menu,
    double: event => {
      const file = itemOf(now?.under(...at(event)));
      if (file) {
        host.shell.openDoc(file);
      }
    },
  };
}

/* the types of the files there are now, those of the most files first */
function typesOf(player: Player): Typed[] {
  const counts = new Map<string, number>();
  for (const { type } of player.scene.files.values()) {
    counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  return [...counts]
    .map(([type, count]) => ({ type, count, colour: player.types.colour(type) }))
    .filter(one => one.colour !== '--dim')
    .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type))
    .slice(0, LISTED);
}

/* what the Properties say of someone, a file or a folder of the picture */
function sheetOf(thing: Thing): PropSheet {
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

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith =
  ({ History }: { History: (props: { item: Item; host: ToolHost }) => VNode }): Tool =>
  (area, item, host) => {
    draw(area, h(History, { key: item.id, item, host }));
  };
