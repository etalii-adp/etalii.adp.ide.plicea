/* What the page of Rubics Cube solver holds while it is open: the cube in 3D, what moves it, and how far that is. What is
   kept is in the document, so that everybody sees the same cube; how a person looks at it is kept in this browser. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Shown } from '../../../../../core/client/common/tool/kit';
import { threeKit } from '../../../../libraries/library-scene/0.0.1/client/public';
import type { ToolDocument } from '../document';
import { isSolved } from '../model/cube';
import { type Course, courseOf, goTo, scrambleWith, settle, turnBy } from '../model/edits';
import { stepAt } from '../model/solution';
import { scrambleOf } from '../model/turns';
import { Player } from './player';
import { type Looked, type Sight, Stage } from './stage';

const SPEED = 'games-rubics-speed';
const LIGHTS = 'games-rubics-lights';

export interface Cubed {
  readonly room: (element: HTMLDivElement | null) => void;
  readonly course: Course;
  readonly player: Player;
  /** Whether the cube moves by itself. */
  readonly busy: boolean;
  /** How many turns of the solution are made, as is shown, and the one that is being made. */
  readonly made: number;
  readonly making: number | undefined;
  /** The step the cube is at. */
  readonly at: number;
  readonly speed: number;
  readonly lights: boolean;
  readonly sight: Sight;
  readonly note: string;
  readonly locked: boolean;
  scramble: () => void;
  /** Goes to a place in the solution, by its turns. */
  go: (made: number) => void;
  stop: () => void;
  hasten: (speed: number) => void;
  light: () => void;
  /** Shows it another way, or as a cube again where it is shown that way already. */
  show: (sight: Sight) => void;
  home: () => void;
}
const said = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export function useCube(shown: Shown<ToolDocument>): Cubed {
  const { host, item, doc, change, locked, pick } = shown;
  const course = courseOf(doc ?? {});
  const element = useRef<HTMLDivElement | null>(null);
  const stage = useRef<Stage | null>(null);
  const [player] = useState(() => new Player());
  const [, setWent] = useState('');
  const [note, setNote] = useState('Taking the cube out of its box');
  const [sight, setSight] = useState<Sight>('cube');
  const [speed, setSpeed] = useState(() => Number(host.shell.looked(SPEED)) || 1);
  const [lights, setLights] = useState(() => host.shell.looked(LIGHTS) !== false);
  const now = useRef(shown);
  now.current = shown;
  const lookName = `games-rubics:${item.id}`;
  player.speed = speed;

  /* the page is drawn again only when another turn begins or ends, not at every picture of the cube */
  const went = (): void => {
    setWent(`${player.shown.length} ${player.turn?.at ?? ''} ${player.busy}`);
  };
  useEffect(() => {
    const room = element.current;
    let left = false;
    if (room) {
      threeKit()
        .then(kit => {
          if (left) {
            return;
          }
          stage.current = new Stage(
            room,
            kit,
            {
              player,
              free: () => !now.current.locked && !player.busy,
              turned: turn => {
                void now.current.change(held => {
                  turnBy(held, [turn]);
                });
              },
              went,
              clicked: sticker => {
                pick(sticker === undefined ? '' : `sticker-${sticker}`);
              },
            },
            host.shell.looked(lookName) as Looked | undefined,
          );
          setNote('');
        })
        .catch((error: unknown) => {
          setNote('');
          host.problems.failed(item, `The cube cannot be drawn: ${said(error)}`);
        });
    }
    return () => {
      left = true;
      if (stage.current) {
        host.shell.look(lookName, stage.current.looked());
        stage.current.dispose();
        stage.current = null;
      }
    };
  }, [item.id]);

  /* whoever changed the document, a person here or elsewhere or the agent, the cube turns to how it is now */
  const before = useRef<Course | undefined>(undefined);
  const key = `${course.start.join('')}|${course.all.join(' ')}`;
  useEffect(() => {
    const was = before.current;
    before.current = course;
    if (!was) {
      player.jump(course.start, course.all);
    } else {
      const solving = course.base.join('') === was.base.join('') && course.made > player.shown.length - was.scramble.length - was.turns.length;
      player.to(course.start, course.all, solving);
    }
    went();
    stage.current?.draw();
  }, [key]);

  const count = course.scramble.length + course.turns.length;
  /* until the cube is as it was before the solution, none of that is made */
  const shownSame = player.shown.length >= count;
  const made = Math.min(shownSame ? player.shown.length - count : 0, course.solution.turns.length);
  const turn = player.turn;
  const making = turn && turn.at >= count ? turn.at - count : undefined;
  const at = stepAt(course.solution, making ?? made);
  const { busy } = player;

  const marks = lights && made < course.solution.turns.length && (made > 0 || making !== undefined) ? (course.solution.steps[at]?.pieces ?? []) : [];
  useEffect(() => {
    stage.current?.mark(marks);
  }, [marks.join(), note]);

  /* a cube that a person sees being solved is worth a party */
  const mixed = useRef(false);
  useEffect(() => {
    if (busy) {
      mixed.current ||= !isSolved(player.cube);
    } else if (mixed.current && isSolved(player.cube)) {
      mixed.current = false;
      stage.current?.celebrate();
    }
  }, [busy, player.shown.length]);

  return {
    room: node => {
      element.current = node;
    },
    course,
    player,
    busy,
    made,
    making,
    at,
    speed,
    lights,
    sight,
    note,
    locked,
    scramble: () =>
      void change(held => {
        scrambleWith(held, scrambleOf());
      }),
    go: to =>
      void change(held => {
        goTo(held, to);
      }),
    stop: () => {
      player.stop(turns => {
        void now.current.change(held => {
          settle(held, turns);
        });
      });
      stage.current?.draw();
    },
    hasten: to => {
      setSpeed(to);
      host.shell.look(SPEED, to);
    },
    light: () => {
      setLights(!lights);
      host.shell.look(LIGHTS, !lights);
    },
    show: asked => {
      const to = asked === sight ? 'cube' : asked;
      setSight(to);
      stage.current?.show(to);
    },
    home: () => {
      stage.current?.home();
    },
  };
}
