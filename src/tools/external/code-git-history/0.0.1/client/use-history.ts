/* What the view of the history of a repository does: playing it, following a person and moving over it. */
import {
  type Item,
  type KeyScope,
  type MenuEntry,
  type PropSheet,
  type ToolHost,
  besideEverything,
  keyScope,
  menuAfterPress,
  moveButton,
  wheelTurn,
} from '../../../../../core/client/portal/tool/kit';
import {
  BARS,
  COLOURED,
  type HistoryView,
  LEGEND,
  type Look,
  PLACES,
  RESTS,
  legendOf,
  lookOf,
  sheetOf,
} from './opened';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Player } from './player';
import {
  type ColouredBy,
  type Commit,
  type Course,
  type SizedFile,
  type Touched,
  busyness,
  dayOf,
  minuteOf,
  speedFor,
} from '../format/history';
import { File, Person, type Thing } from '../format/scene';
import { MODES, type Mode } from './stage';
import { clicked } from './clicked';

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
        touched: (from, count) => host.service.call<Touched>(item, 'historyTouched', { from, count }),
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
    made.by = look.by;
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
  const colourBy = (by: ColouredBy): void => {
    now?.colourBy(by);
    keep({ by });
  };
  const goTo = (place: number): void => {
    if (course) {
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
  const place = sliding ?? (course ? (now.at >= course.last ? PLACES : ((now.at - course.first) / span) * PLACES) : 0);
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
      ...COLOURED.map(({ by, does }) => ({
        label: does,
        checked: now.by === by,
        action: () => {
          colourBy(by);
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
        label: 'Legend',
        checked: legend,
        action: () => {
          setLegend(!legend);
          now.beside = legend ? 0 : LEGEND;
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
  const atEnd = !!course && now.at >= course.last;
  /* where less than a day passes in a second, the time is what moves */
  const day = course?.total ? (now && now.speed < 1 ? minuteOf : dayOf)(shownAt) : '';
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
    by: now?.by ?? 'type',
    legend: now && legend && files ? legendOf(now) : undefined,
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
    colourBy,
    only: group => {
      if (now) {
        now.only = group;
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
