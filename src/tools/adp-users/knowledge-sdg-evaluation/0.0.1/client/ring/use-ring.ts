/* What the Ring keeps while it shows: how its targets lie while a goal opens, which cards are open, and drawing a line
   from a passage to a target, or from one target to another. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  type Point,
  addsToSelection,
  follow,
  onPlane,
  still,
  take,
  thingAt,
} from '../../../../../../core/client/portal/tool/kit';
import { partOf } from '../../format/operations';
import { targetOf } from '../../format/goals';
import {
  type Angles,
  type Bond,
  type Card,
  type Node,
  anglesOf,
  between,
  bondsOf,
  insideOf,
  midOf,
  pathOf,
  pathTo,
  placed,
  pointAt,
  INNER,
} from './ring';
import type { SdgDrawn } from '../opened';
import { NO_CONNECTION, TENSION, directionOf } from '../ways';

const TAKES = 380;
/* the angles of the targets, which go from where they were to where they belong as a goal opens or closes */
function useAngles(goal: number): Angles {
  const to = useMemo(() => anglesOf(goal), [goal]);
  const [now, setNow] = useState(to);
  const shown = useRef(to);
  useEffect(() => {
    const from = shown.current;
    if (from === to) {
      return;
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shown.current = to;
      setNow(to);
      return;
    }
    const started = performance.now();
    let frame = 0;
    const step = (time: number): void => {
      const share = Math.max(0, Math.min(1, (time - started) / TAKES));
      shown.current = share < 1 ? between(from, to, share) : to;
      setNow(shown.current);
      if (share < 1) {
        frame = requestAnimationFrame(step);
      }
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [to]);
  return now;
}

export interface RingState {
  readonly angles: Angles;
  readonly path: readonly Node[];
  readonly cards: readonly Card[];
  readonly bonds: readonly Bond[];
  readonly over: string;
  readonly setOver: (target: string) => void;
  readonly openCard: (id: string) => void;
  readonly pressCard: (event: PointerEvent, card: Card, port: boolean) => void;
  readonly pressTarget: (event: PointerEvent, target: string) => void;
  readonly openGoal: (goal: number) => void;
}

/** What the Ring keeps while it shows, and what its presses and drags do. */
export function useRing({ shown, state, edits, doc }: SdgDrawn): RingState {
  const { look, setLook, sections, at, sought, plane, drawBand, refuse, selecting } = state;
  const { pick, locked, way } = shown;
  const angles = useAngles(look.goal);
  const path = useMemo(() => pathOf(sections, look.path), [sections, look.path]);
  const cards = useMemo(() => placed(insideOf(path.at(-1) ?? { id: 'root', name: '', all: [] })), [path]);
  const bonds = useMemo(() => bondsOf(cards, at, angles, look.goal), [cards, at, angles, look.goal]);
  const [over, setOver] = useState('');
  useEffect(() => {
    const part = sought && partOf(sought.element);
    const passage =
      part?.what === 'v' ? doc.verdicts.find(one => one.id === part.id)?.passage : part?.what === 'p' ? part.id : '';
    if (passage && !cards.some(card => card.passage?.id === passage)) {
      setLook({ path: pathTo(sections, passage), tensions: false });
    } else if (part?.what === 'x' && !look.tensions) {
      setLook({ tensions: true });
    }
  }, [sought?.times]);
  const openGoal = (goal: number): void => {
    setLook({ goal: look.goal === goal ? 0 : goal });
  };
  /* follows the pointer with a line from a point, and tells what it was let go on; a goal under it opens on the way */
  const draw = (event: PointerEvent, from: Point, done: (target: string) => void, clicked: () => void): void => {
    const surface = plane.current;
    if (!surface) {
      return;
    }
    let moved = false;
    let last = '';
    follow(event, surface, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) {
          return;
        }
        moved = true;
        const to = onPlane(surface, { x: now.clientX, y: now.clientY });
        drawBand(`M${from.x.toFixed(1)} ${from.y.toFixed(1)}L${to.x.toFixed(1)} ${to.y.toFixed(1)}`);
        const under = thingAt(surface, now.clientX, now.clientY, 'data-element') ?? '';
        setOver(under.startsWith('t:') ? under.slice(2) : '');
        if (under.startsWith('g:') && under !== last) {
          setLook({ goal: Number(under.slice(2)) });
        }
        last = under;
      },
      up: now => {
        drawBand(null);
        setOver('');
        if (!moved) {
          clicked();
          return;
        }
        const under = thingAt(surface, now.clientX, now.clientY, 'data-element');
        if (under?.startsWith('t:')) {
          done(under.slice(2));
        } else {
          refuse('Let go on a target of the ring. Over the number of a goal, the goal opens.');
        }
      },
      cancel: () => {
        drawBand(null);
        setOver('');
      },
    });
  };
  const pressed = (event: PointerEvent): boolean => {
    if (event.button) {
      return false;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    plane.current?.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    refuse(null);
    return true;
  };
  const pressCard: RingState['pressCard'] = (event, card, port) => {
    const element = card.passage ? `p:${card.passage.id}` : `s:${card.id}`;
    if (!event.button && addsToSelection(event) && card.passage) {
      selecting.press(element)(event);
      return;
    }
    if (!pressed(event)) {
      return;
    }
    const { passage } = card;
    const direction = directionOf(way);
    if (!passage || locked || (!port && !direction)) {
      pick(element);
      return;
    }
    draw(
      event,
      card,
      target => {
        edits.say([passage.id], target, direction ?? 'for');
      },
      () => {
        pick(element);
      },
    );
  };
  const pressTarget: RingState['pressTarget'] = (event, target) => {
    if (!pressed(event)) {
      return;
    }
    const select = (): void => {
      pick(`t:${target}`);
    };
    if (locked) {
      select();
    } else if (way === NO_CONNECTION) {
      edits.without([target]);
    } else if (way === TENSION || look.tensions) {
      draw(
        event,
        pointAt(midOf(angles, target), INNER),
        other => {
          setLook({ tensions: true });
          edits.tie(target, other);
        },
        select,
      );
    } else {
      select();
      const goal = targetOf(target)?.goal ?? 0;
      if (goal !== look.goal) {
        openGoal(goal);
      }
    }
  };
  return {
    angles,
    path,
    cards,
    bonds,
    over,
    setOver,
    openCard: id => {
      setLook({ path: [...path.slice(1).map(one => one.id), id] });
    },
    pressCard,
    pressTarget,
    openGoal,
  };
}

/** What a part of the Ring is drawn with. */
export interface Given {
  readonly of: SdgDrawn;
  readonly ring: RingState;
}
