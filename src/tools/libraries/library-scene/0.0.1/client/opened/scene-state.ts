/* What the page of a scene keeps: its file, what is selected, and how it is looked at. */
import {
  type Adapter,
  type Built,
  type Moment,
  type Section,
  type Working,
  keepMoment,
  putIn,
  textIn,
  why,
} from '../adapters/adapter';
import { type Dispatch, type StateUpdater, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  type Item,
  type MenuEntry,
  type Named,
  type ToolHost,
  idsOf,
  pickedOf,
  toggled,
} from '../../../../../../core/client/portal/tool/kit';
import { asText } from '../../../../../../core/platform/texts/as-text';
import { MODES, type SceneShown, type Timed, lookName } from './scene-shared';
import { Viewport } from '../viewport/viewport-class';
import type { Files } from '../gltf-stage';
import { threeKit } from '../three';
import { type HandleMode, dispose } from '../viewport';
import type { RefObject } from 'preact';

/** What the rest of it takes of this. */
export interface SceneState<P> {
  readonly viewport: RefObject<Viewport | null>;
  readonly built: RefObject<Built | null>;
  readonly timed: Timed;
  readonly put: (clip: string, seconds: number) => void;
  readonly setTimed: Dispatch<StateUpdater<Timed>>;
  readonly host: ToolHost;
  readonly item: Item;
  readonly sections: readonly Section[];
  readonly chosen: string;
  readonly setSays: Dispatch<StateUpdater<string>>;
  readonly ids: string[];
  readonly parsed: P;
  readonly locked: boolean;
  readonly change: (by: (was: string, named: Named) => string, pick?: string | (() => string)) => void;
  readonly now: RefObject<{ props: SceneShown; parsed: P; ids: string[]; timed: Timed; through: string }>;
  readonly unreadable: string | undefined;
  readonly setChosen: Dispatch<StateUpdater<string>>;
  readonly openMenu: (key: string, x: number, y: number) => void;
  readonly element: RefObject<HTMLDivElement | null>;
  readonly menuOf: (keys: readonly string[]) => MenuEntry[];
  readonly note: string;
  readonly lookThrough: (camera: string) => void;
  readonly through: string;
  readonly says: string;
  readonly wide: number;
  readonly setWide: Dispatch<StateUpdater<number>>;
}

/** What the page of a scene keeps: its file, what is selected, and how it is looked at. */
export function useSceneState<P>(props: SceneShown, adapter: Adapter<P>): SceneState<P> {
  const { host, item, doc, locked } = props;
  const text = doc ? textIn(adapter, doc) : '';
  const parsed = useMemo(() => adapter.read(text), [adapter, text]);
  const sections = useMemo(() => adapter.sections(parsed), [adapter, parsed]);
  const unreadable = adapter.unreadable(parsed);
  const ids = useMemo(() => idsOf(props.picked), [props.picked]);
  const [, tick] = useState(0);
  const [chosen, setChosen] = useState(() => asText(host.shell.looked(lookName(item.id, 'tab'))));
  const [wide, setWide] = useState(() => Number(host.shell.looked(lookName(item.id, 'wide'))) || 260);
  const [note, setNote] = useState('');
  const [through, setThrough] = useState('');
  const [timed, setTimed] = useState<Timed>({ clip: '', seconds: 0, playing: false });
  const element = useRef<HTMLDivElement | null>(null);
  const viewport = useRef<Viewport | null>(null);
  const built = useRef<Built | null>(null);
  const framed = useRef(false);
  /* the camera what plays last named, and what a click last said */
  const seen = useRef<string | undefined>(undefined);
  const [says, setSays] = useState('');
  /* the document the viewport shows, which is the one before while what is drawn is built again */
  const drawn = useRef(doc);
  /* what the viewport calls something, by what the document of the page calls it; nothing where it is gone */
  const calledNow = (key: string): string | undefined => {
    const { doc: latest } = now.current.props;
    return key && adapter.follow && drawn.current && latest ? adapter.follow(drawn.current, latest).at(key) : key;
  };
  /* what the callbacks of the viewport read, as it is at the latest draw */
  const now = useRef({ props, parsed, ids, timed, through });
  now.current = { props, parsed, ids, timed, through };
  const files: Files = useMemo(() => ({ bytes: path => host.hierarchy.bytes(item, path) }), [host, item]);
  const change = (by: (was: string, named: Named) => string, pick?: string | (() => string)): void => {
    void now.current.props
      .change((box, named) => {
        putIn(adapter, box, by(textIn(adapter, box), named));
      }, pick)
      .catch((error: unknown) => {
        host.problems.failed(item, why(error));
      });
  };
  const working = (): Working => ({
    host,
    item,
    change: now.current.props.change,
    pick: keys => {
      now.current.props.pick(pickedOf(keys));
    },
    locked: now.current.props.locked,
    frame: keys => {
      viewport.current?.frame(keys);
    },
    through: lookThrough,
    moment: { clip: now.current.timed.clip, seconds: now.current.timed.seconds },
    go,
  });
  const menuOf = (keys: readonly string[]): MenuEntry[] => {
    const offer = host.collaboration.offer(item);
    return [
      ...adapter.menu(text, now.current.parsed, keys, working()),
      ...(offer ? (['-', offer] satisfies MenuEntry[]) : []),
    ];
  };
  const openMenu = (key: string, x: number, y: number): void => {
    const keys = key && !now.current.ids.includes(key) ? [key] : now.current.ids;
    if (key && !now.current.ids.includes(key)) {
      now.current.props.pick(key);
    }
    host.shell.menu(menuOf(keys), x, y);
  };
  function lookThrough(camera: string): void {
    setThrough(camera);
    viewport.current?.lookThrough(camera ? (built.current?.cameras.get(camera) ?? null) : null);
  }
  /* puts what plays at a moment, seen through the camera that moment names where what plays names cameras */
  function put(clip: string, seconds: number): void {
    const playing = built.current?.playing;
    playing?.at(clip, seconds);
    const camera = playing?.through?.(clip, seconds);
    if (camera !== undefined && camera !== seen.current) {
      seen.current = camera;
      lookThrough(camera);
    }
  }
  /* shows another moment, of any clip, and stops there */
  function go(moment: Moment): void {
    const clip = built.current?.playing?.clips.find(one => one.id === moment.clip);
    if (clip) {
      const at = Math.max(0, Math.min(clip.seconds, moment.seconds));
      setSays('');
      put(clip.id, at);
      viewport.current?.changed();
      setTimed({ clip: clip.id, seconds: at, playing: false });
    }
  }
  /* the viewport is made once the room is there, and taken down with the page */
  useEffect(
    () => () => {
      const view = viewport.current;
      if (view) {
        host.shell.look(lookName(item.id, 'view'), view.looked());
        view.dispose();
      }
      viewport.current = null;
      built.current?.gone?.();
      built.current = null;
      keepMoment(item.id, null);
    },
    [host, item.id],
  );
  /* what is drawn is built again whenever the text is another */
  useEffect(() => {
    let stale = false as boolean;
    const isStale = (): boolean => stale;
    if (unreadable !== undefined || !element.current) {
      return undefined;
    }
    const room = element.current;
    setNote(built.current ? '' : `Opening the ${adapter.word}`);
    void (async () => {
      try {
        const kit = await threeKit();
        if (stale) {
          return;
        }
        const view =
          viewport.current ??
          (viewport.current = new Viewport(room, kit, {
            pick: (pressedOn, adds) => {
              const key = calledNow(pressedOn) ?? '';
              const { ids: had, props: latest } = now.current;
              const pressed = key && !adds ? adapter.pressed?.(now.current.parsed, key) : undefined;
              if (pressed) {
                if (pressed.moment) {
                  go(pressed.moment);
                }
                setSays(pressed.says ?? '');
                return;
              }
              latest.pick(key ? (adds ? pickedOf(toggled(had, key)) : key) : adds ? pickedOf(had) : '');
            },
            placed: (key, at) => {
              const held = calledNow(key);
              if (held !== undefined) {
                change((was, named) => adapter.placed(was, named.one(held), at, now.current.timed));
              }
            },
            menu: (key, x, y) => {
              openMenu(calledNow(key) ?? '', x, y);
            },
            places: key => !now.current.props.locked && adapter.places(now.current.parsed, calledNow(key) ?? ''),
          }));
        const made = await adapter.build(kit, parsed, files, () => {
          view.changed();
        });
        /* what a person drags stays in their hand until they let go of it */
        while (view.dragging && !isStale()) {
          await new Promise(requestAnimationFrame);
        }
        if (isStale()) {
          dispose(made.root);
          return;
        }
        const { timed: at } = now.current;
        const [clipNow, throughNow] = [calledNow(at.clip), calledNow(now.current.through)];
        drawn.current = doc;
        setThrough(throughNow ?? '');
        built.current?.gone?.();
        built.current = made;
        view.show(made.root, { zUp: made.zUp, scale: made.scale });
        const said = (): void => {
          const missed = made.missed();
          setNote(
            missed.length
              ? `${missed.length === 1 ? 'One thing is' : `${missed.length} things are`} not shown: ${missed.slice(0, 3).join('; ')}`
              : '',
          );
        };
        const clips = made.playing?.clips ?? [];
        const plays = clips.find(one => one.id === clipNow);
        const clip = plays ?? clips[0];
        if (clip) {
          seen.current = undefined;
          put(clip.id, Math.min(at.seconds, clip.seconds));
        }
        if (!clip || clip.id !== at.clip) {
          setTimed(plays ? { ...at, clip: plays.id } : { clip: clip?.id ?? '', seconds: 0, playing: false });
        }
        if (!framed.current) {
          framed.current = true;
          const kept = host.shell.looked(lookName(item.id, 'view')) as ReturnType<Viewport['looked']> | undefined;
          if (kept && Array.isArray(kept.target)) {
            view.look(kept);
          } else {
            view.frame();
          }
        }
        if (seen.current) {
          /* framing chose the viewport's own point: what plays is seen through its camera again */
          lookThrough(seen.current);
        }
        view.select(now.current.ids);
        said();
        tick(count => count + 1);
        void made.loaded.then(() => {
          if (!stale) {
            if (!host.shell.looked(lookName(item.id, 'view'))) {
              view.frame();
              if (seen.current) {
                lookThrough(seen.current);
              }
            }
            view.changed();
            said();
          }
        });
      } catch (error) {
        if (!stale) {
          setNote(`The ${adapter.word} cannot be drawn: ${why(error)}`);
        }
      }
    })();
    return () => {
      stale = true;
    };
  }, [parsed, unreadable]);
  /* what is selected and the way to work, as the viewport marks them; what is selected is told to the others */
  useEffect(() => {
    /* while what is drawn is built again it calls things what they were: it is marked once that is there */
    if (!adapter.follow || drawn.current === doc) {
      viewport.current?.select(ids);
    }
    host.collaboration.report(item, { selection: ids });
  }, [host, item, ids]);
  const way = props.way && MODES.has(props.way) ? (props.way as HandleMode) : 'select';
  useEffect(() => {
    viewport.current?.work(locked ? 'select' : way);
  }, [way, locked]);
  /* what the others do, drawn as it changes */
  useEffect(
    () =>
      host.collaboration.watch(item, () => {
        tick(count => count + 1);
      }),
    [host, item],
  );
  return {
    viewport,
    built,
    timed,
    put,
    setTimed,
    host,
    item,
    sections,
    chosen,
    setSays,
    ids,
    parsed,
    locked,
    change,
    now,
    unreadable,
    setChosen,
    openMenu,
    element,
    menuOf,
    note,
    lookThrough,
    through,
    says,
    wide,
    setWide,
  };
}
