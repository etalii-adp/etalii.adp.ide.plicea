/* The 3D view of a model: what is drawn is built again whenever the model is another, in the viewport of the scene
   library, which tells what was clicked and where a handle left an element. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { pickedOf, toggled, type Shown } from '../../../../../core/client/portal/tool/kit';
import {
  threeKit,
  Viewport,
  type HandleMode,
  type Looked,
} from '../../../../libraries/library-scene/0.0.1/client/public';
import { elementIn } from '../format/elements';
import type { Model } from '../format/model';
import { stageOf } from './stage';
import { change, why, type Box } from './working';

export interface RoomProps {
  readonly shown: Shown<Box>;
  readonly model: Model;
  readonly ids: readonly string[];
  /** the storey that shows alone; every storey where none is said */
  readonly only: string | undefined;
  readonly mode: HandleMode;
  readonly menu: (key: string, x: number, y: number) => void;
  /** is handed what looks at some elements, or at everything */
  readonly frames: (frame: ((keys: readonly string[]) => void) | undefined) => void;
}
export interface RoomLooks {
  readonly room: (element: HTMLDivElement | null) => void;
  readonly note: string;
  readonly ready: boolean;
}
/* what the kinds of shape that are not drawn are called on the page */
const missedSaid = (missed: readonly string[]): string =>
  missed.length
    ? `Some shapes are not drawn: ${missed.slice(0, 3).join(', ')}${missed.length > 3 ? ' and more' : ''}`
    : '';

/** What the 3D view holds and does. */
export function useRoom(props: RoomProps): RoomLooks {
  const { shown, model, ids, only, mode } = props;
  const { host, item, locked } = shown;
  const lookName = `bim-3d:${item.id}`;
  const element = useRef<HTMLDivElement | null>(null);
  const viewport = useRef<Viewport | null>(null);
  const [note, setNote] = useState('Opening the 3D view');
  const [again, setAgain] = useState(0);
  const now = useRef(props);
  now.current = props;

  useEffect(
    () => () => {
      const view = viewport.current;
      if (view) {
        host.shell.look(lookName, view.looked());
        view.dispose();
      }
      viewport.current = null;
      now.current.frames(undefined);
    },
    [host, item.id],
  );
  useEffect(() => {
    const room = element.current;
    const left = new AbortController();
    if (!room) {
      return undefined;
    }
    const placed = (key: string, to: readonly [number, number, number], turn: number): void => {
      const { shown: latest, model: was } = now.current;
      const one = elementIn(was, key);
      if (!one) {
        return;
      }
      const round = (value: number): number => Math.round(value * 1000) / 1000 || 0;
      const by = to.map((value, axis) => round(value - (one.at[axis] ?? 0)));
      const [dx = 0, dy = 0, dz = 0] = by;
      const turned = Math.round(turn);
      if (dx || dy || dz || turned) {
        change({ host, item, change: latest.change, locked: latest.locked }, edit => {
          if (turned) {
            edit.turnTo(key, one.turn + turned);
          } else {
            edit.move([key], dx, dy, dz);
          }
          return undefined;
        });
      }
      /* the model may hold it elsewhere than the handle left it, as a door that stays in its wall */
      setAgain(count => count + 1);
    };
    void (async () => {
      try {
        const kit = await threeKit();
        if (left.signal.aborted) {
          return;
        }
        const first = !viewport.current;
        const view =
          viewport.current ??
          (viewport.current = new Viewport(room, kit, {
            pick: (key, adds) => {
              const { shown: latest, ids: had } = now.current;
              latest.pick(key ? (adds ? pickedOf(toggled(had, key)) : key) : adds ? pickedOf(had) : '');
            },
            placed: (key, at) => {
              placed(key, at.position, now.current.mode === 'turn' ? at.rotation[2] : 0);
            },
            menu: (key, x, y) => {
              now.current.menu(key, x, y);
            },
            places: key => {
              const one = now.current.shown.locked ? undefined : elementIn(now.current.model, key);
              return !!one && (now.current.mode !== 'turn' || one.made !== 'filling');
            },
            upright: true,
          }));
        const made = stageOf(kit, model, only === undefined ? undefined : new Set([only]));
        view.show(made.root, { zUp: true, scale: 1 });
        if (first) {
          const kept = host.shell.looked(lookName) as Looked | undefined;
          if (kept && Array.isArray(kept.target)) {
            view.look(kept);
          } else {
            view.frame();
          }
          now.current.frames(keys => {
            viewport.current?.frame(keys);
          });
          view.work(now.current.mode);
        }
        view.select(now.current.ids);
        setNote(missedSaid(made.missed));
      } catch (error) {
        if (!left.signal.aborted) {
          setNote(`The 3D view cannot be drawn: ${why(error)}`);
        }
      }
    })();
    return () => {
      left.abort();
    };
  }, [model, only, again]);
  useEffect(() => {
    viewport.current?.select(ids);
  }, [ids]);
  useEffect(() => {
    viewport.current?.work(locked ? 'select' : mode);
  }, [mode, locked]);
  return {
    room: room => {
      element.current = room;
    },
    note,
    ready: !note.startsWith('Opening'),
  };
}
