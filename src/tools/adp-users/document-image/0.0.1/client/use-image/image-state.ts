/* The picture that is open on its stage, what is selected on it, and how it is looked at. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Stage } from '../stage-class';
import { type ImageShown, type Together, colourKept, useSession } from '../opened';
import { type Look, NOTHING } from '../drawn-image';
import {
  type Item,
  type PlaneView,
  type Presence,
  SELECT,
  type ToolHost,
  idsOf,
  pickedOf,
  useHeldSelect,
} from '../../../../../../core/client/portal/tool/kit';
import { MARK_LABELS, type Size, addMark, changeMark, crop, removeMarks, turnedSize } from '../operations';
import type { Box, ImageDocument } from '../../document';
import type { StageSays } from '../stage';
import { fabric } from '../../../../../libraries/library-image/0.0.1/client/public';
import type { NoPicture, Session, Worked } from '../sessions';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface ImageState {
  readonly edit: (by: (to: ImageDocument) => void, label: string, of?: string) => void;
  readonly whole: Size;
  readonly worked: Worked | undefined;
  readonly host: ToolHost;
  readonly item: Item;
  readonly none: NoPicture | undefined;
  readonly doc: ImageDocument;
  readonly no: string | null;
  readonly stage: Stage | undefined;
  readonly removeSelected: (ids: readonly string[]) => void;
  readonly selected: string[];
  readonly pick: (element: string) => void;
  readonly together: Together | undefined;
  readonly way: string;
  readonly choose: ((way: string) => void) | undefined;
  readonly locked: boolean;
  readonly session: Session;
  readonly ready: boolean;
  readonly picture: HTMLImageElement | undefined;
  readonly draws: boolean;
  readonly room: RefObject<HTMLDivElement | null>;
  readonly element: RefObject<HTMLDivElement | null>;
  readonly view: PlaneView;
  readonly shared: Presence | null;
  readonly up: (() => void) | undefined;
}

/** The picture that is open on its stage, what is selected on it, and how it is looked at. */
export function useImageState(props: ImageShown): ImageState {
  const { host, item, picked, pick, choose, up, together } = props;
  const [stage, setStage] = useState<Stage>();
  /* a change that was refused leaves what is drawn where it was before it */
  const session = useSession(props, () => stage?.again());
  const { worked, none } = session;
  const doc = worked?.doc ?? NOTHING;
  const locked = props.locked || !worked || !!session.fixed;
  const way = locked ? SELECT : (props.way ?? SELECT);
  const picture = worked?.from.picture;
  const size = useMemo(
    (): Size => (picture ? { width: picture.naturalWidth, height: picture.naturalHeight } : { width: 1, height: 1 }),
    [picture],
  );
  const whole = turnedSize(size, doc.turn);
  const ready = !!worked;
  const draws = !session.moves;
  /* drawn again when what the others do in a collaboration of it changes */
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(count => count + 1);
      }),
    [item.id],
  );
  const shared = together?.presence() ?? null;
  const selected = useMemo(() => idsOf(picked).filter(id => doc.marks.some(mark => mark.id === id)), [picked, doc]);
  useEffect(() => {
    if (shared) {
      together?.report({ selection: selected });
    }
  }, [!!shared, selected.join()]);
  /* the stage tells what a person did to what the page is by then */
  const room = useRef<HTMLDivElement>(null);
  const element = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<PlaneView>({ k: 1, x: 0, y: 0 });
  const key = `image-${item.id}`;
  const edit = (by: (to: ImageDocument) => void, label: string, of?: string): void => {
    session.change(by, label, of);
  };
  const held = useHeldSelect(() => ({
    way,
    locked,
    busy: !!stage?.busy(),
    choose: to => choose?.(to),
  }));
  const says: StageSays = {
    picked: ids => {
      held.picked(ids.length > 0);
      pick(pickedOf(ids));
    },
    changed: marks => {
      edit(to => {
        for (const [id, now] of marks) {
          changeMark(to, id, now);
        }
      }, 'Change drawing');
    },
    drew: mark => {
      let id = '';
      edit(to => {
        id = addMark(to, mark);
      }, `Draw ${MARK_LABELS[mark.kind].toLowerCase()}`);
      /* one after another is drawn with the pen; anything else is placed and scaled next */
      if (mark.kind !== 'pen') {
        pick(id);
        choose?.(SELECT);
      }
    },
    cropped: (box: Box) => {
      let some = false as boolean;
      edit(to => {
        some = crop(to, whole, box);
      }, 'Crop image');
      if (some) {
        choose?.(SELECT);
      }
    },
    wrote: (id, now) => {
      if (!now.text) {
        removeSelected([id]);
      } else if (doc.marks.find(mark => mark.id === id)?.text !== now.text) {
        edit(to => {
          changeMark(to, id, now);
        }, 'Edit text');
      }
    },
    viewed: now => {
      setView(now);
      const area = room.current;
      if (area) {
        const look: Look = {
          x: (area.clientWidth / 2 - now.x) / now.k,
          y: (area.clientHeight / 2 - now.y) / now.k,
          zoom: now.k,
        };
        if (shared) {
          together?.report({ view: look });
        }
      }
    },
    pointed: at => {
      held.over(!!at);
      if (shared) {
        together?.report({ pointer: at });
      }
    },
    ended: () => {
      held.ended();
    },
  };
  const latest = useRef(says);
  latest.current = says;
  useEffect(() => {
    const [area, around] = [room.current, element.current];
    if (!ready || !area || !around) {
      return;
    }
    let made: Stage | undefined;
    let left = false;
    fabric().then(
      F => {
        if (left) {
          return;
        }
        /* Fabric wraps the canvas in an element of its own, so it is no element Preact draws */
        const canvas = document.createElement('canvas');
        around.replaceChildren(canvas);
        made = new Stage(F, area, canvas, {
          picked: ids => {
            latest.current.picked(ids);
          },
          changed: marks => {
            latest.current.changed(marks);
          },
          drew: mark => {
            latest.current.drew(mark);
          },
          cropped: box => {
            latest.current.cropped(box);
          },
          wrote: (id, now) => {
            latest.current.wrote(id, now);
          },
          viewed: now => {
            latest.current.viewed(now);
          },
          pointed: at => {
            latest.current.pointed(at);
          },
          ended: () => {
            latest.current.ended();
          },
        });
        setStage(made);
      },
      () => {
        host.problems.failed(item, 'The image editor could not be loaded.');
      },
    );
    return () => {
      left = true;
      setStage(undefined);
      if (made) {
        const { view, isKept } = made;
        host.shell.look(key, isKept() ? view : null);
        made.dispose();
      }
    };
  }, [item.id, ready]);
  useLayoutEffect(() => {
    if (stage) {
      const first = !stage.shown();
      stage.show({ doc, picture, draws, size, selected, way, locked, colour: colourKept(host) });
      const kept = host.shell.looked(key) as PlaneView | null | undefined;
      if (first && kept) {
        stage.setView(kept);
      }
    }
  }, [stage, doc, picture, draws, size, selected, way, locked]);
  /* the view of whom this page follows */
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    const area = room.current;
    if (followed && stage && area) {
      const { x, y, zoom: k } = followed;
      stage.setView({ k, x: area.clientWidth / 2 - x * k, y: area.clientHeight / 2 - y * k });
    }
  }, [stage, followed?.x, followed?.y, followed?.zoom]);
  const no = session.fixed ?? (locked ? 'The image cannot be changed.' : null);
  /* ---- the menu and the keys ---- */
  function removeSelected(ids: readonly string[]): void {
    edit(
      to => {
        removeMarks(to, ids);
      },
      ids.length > 1 ? 'Remove drawings' : 'Remove drawing',
    );
    pick('');
  }
  return {
    edit,
    whole,
    worked,
    host,
    item,
    none,
    doc,
    no,
    stage,
    removeSelected,
    selected,
    pick,
    together,
    way,
    choose,
    locked,
    session,
    ready,
    picture,
    draws,
    room,
    element,
    view,
    shared,
    up,
  };
}
