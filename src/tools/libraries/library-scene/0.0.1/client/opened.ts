/* What the page of a scene tool does (the template that draws it is opened.tsx): it reads the document with the adapter
   of its format (adapter.ts), builds what it draws in a viewport of three.js (viewport.ts) whenever the text changes,
   keeps what is selected, the way to work and the moment that shows, and makes every change through the adapter, as a
   change of the text of the file. Nothing of it knows USD or glTF. */
import type { VNode } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  clamp,
  follow,
  idsOf,
  pickedOf,
  toggled,
  toolBy,
  type KeyScope,
  type MenuEntry,
  type Named,
  type Presence,
  type Shown,
  type Tool,
  type ToolboxGroup,
} from '../../../../../core/client/portal/tool/kit';
import {
  keepMoment,
  momentOf,
  putIn,
  textIn,
  why,
  type Adapter,
  type Box,
  type Built,
  type Clip,
  type Moment,
  type Row,
  type Section,
  type Working,
} from './adapters/adapter';
import type { Files } from './gltf-stage';
import { threeKit } from './three';
import { dispose, type HandleMode } from './viewport';
import { Viewport } from './viewport/viewport-class';
import { asText } from '../../../../../core/platform/texts/as-text';

/* the ways to work, as the Toolbox offers them: what the handles of the viewport do to what is selected */
export const WAYS: readonly ToolboxGroup[] = [
  {
    title: 'Work',
    entries: [
      { id: 'select', label: 'Select', icon: 'cursor', key: 'V' },
      { id: 'move', label: 'Move', icon: 'move', key: 'G' },
      { id: 'turn', label: 'Turn', icon: 'turn-right', key: 'R' },
      { id: 'scale', label: 'Scale', icon: 'full-screen', key: 'S' },
    ],
  },
];
/* the one way of a format that is only looked at */
const LOOKS: readonly ToolboxGroup[] = [{ title: 'Work', entries: (WAYS[0]?.entries ?? []).slice(0, 1) }];
const MODES: ReadonlySet<string> = new Set<HandleMode>(['select', 'move', 'turn', 'scale']);

export type SceneShown = Shown<Box>;
export interface Timed {
  readonly clip: string;
  readonly seconds: number;
  readonly playing: boolean;
}
/* what the template draws */
export interface SceneLooks {
  readonly word: string;
  /* why nothing is drawn, where that is so */
  readonly unreadable: string | undefined;
  readonly sections: readonly Section[];
  readonly section: Section | undefined;
  readonly choose: (id: string) => void;
  readonly ids: readonly string[];
  readonly rowPressed: (row: Row, event: MouseEvent) => void;
  readonly rowMenu: (row: Row, event: MouseEvent) => void;
  readonly room: (element: HTMLDivElement | null) => void;
  readonly keys: KeyScope;
  /* what the viewport says over itself: that it is loading, or what could not be shown */
  readonly note: string;
  readonly summary: string;
  readonly frame: () => void;
  readonly cameras: ReadonlyArray<{ id: string; label: string }>;
  readonly through: string;
  readonly lookThrough: (camera: string) => void;
  readonly clips: readonly Clip[];
  readonly timed: Timed;
  /* the keys of what is selected, as moments in seconds; whether one is at the moment that shows; setting one there,
     taking it away, and going to the one before or after. Nothing where the format keeps no keys */
  readonly keyed: {
    readonly at: readonly number[];
    readonly here: boolean;
    readonly takes: boolean;
    readonly toggle: () => void;
    readonly go: (by: -1 | 1) => void;
  } | null;
  readonly said: string;
  /* what is said under the picture: what a click said, or what the moment that shows says */
  readonly caption: string;
  readonly play: () => void;
  readonly seek: (seconds: number) => void;
  readonly clip: (id: string) => void;
  readonly shared: Presence | null;
  readonly follow: (id: string | null) => void;
  /* who else has a row selected, by the key of the row */
  readonly others: ReadonlyMap<string, ReadonlyArray<{ name: string; colour: string }>>;
  readonly wide: number;
  readonly resize: (event: PointerEvent) => void;
}

const lookName = (id: string, what: string): string => `scene-${what}:${id}`;

/** What the page of a scene tool holds and does: the document as its adapter reads it, the view, and what is selected. */
export function useScene<P>(props: SceneShown, adapter: Adapter<P>): SceneLooks {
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

  /* playing: the viewport calls before each frame it draws */
  useEffect(() => {
    const view = viewport.current;
    const playing = built.current?.playing;
    if (!view || !playing || !timed.playing) {
      return undefined;
    }
    const clip = playing.clips.find(one => one.id === timed.clip);
    if (!clip || clip.seconds <= 0) {
      return undefined;
    }
    let at = timed.seconds >= clip.seconds ? 0 : timed.seconds;
    let told = 0;
    view.play(passed => {
      at = (at + passed) % clip.seconds;
      put(clip.id, at);
      told += passed;
      if (told > 0.1) {
        told = 0;
        setTimed(was => (was.playing ? { ...was, seconds: at } : was));
      }
    });
    return () => {
      view.play(null);
    };
  }, [timed.playing, timed.clip]);

  const shared = host.collaboration.presence(item);
  const others = new Map<string, Array<{ name: string; colour: string }>>();
  for (const who of shared?.others ?? []) {
    for (const key of who.selection) {
      others.set(key, [...(others.get(key) ?? []), { name: who.name, colour: who.colour }]);
    }
  }
  const section = sections.find(one => one.id === chosen) ?? sections[0];
  const clips = built.current?.playing?.clips ?? [];
  /* a moment a clip can be stopped at: within it, and on a step where the format counts time in steps */
  const stopAt = (clip: Clip, seconds: number): number => {
    const stepped = clip.step ? Math.round(seconds / clip.step) * clip.step : seconds;
    return Math.max(0, Math.min(clip.seconds, Math.round(stepped * 1e6) / 1e6));
  };
  const seek = (seconds: number): void => {
    const clip = clips.find(one => one.id === timed.clip);
    if (clip) {
      const at = stopAt(clip, seconds);
      setSays('');
      put(clip.id, at);
      /* what is selected is marked where it is now */
      viewport.current?.changed();
      setTimed({ clip: clip.id, seconds: at, playing: false });
    }
  };
  /* the Properties read the moment that shows: it is kept for them, and they are drawn again once it stands still */
  keepMoment(item.id, { clip: timed.clip, seconds: timed.seconds });
  useEffect(() => {
    if (!timed.playing && ids.length) {
      host.shell.redraw({ view: false, sheet: true });
    }
  }, [timed.seconds, timed.playing, timed.clip]);
  const moment = { clip: timed.clip, seconds: timed.seconds };
  const keysAt = adapter.keys && ids.length ? adapter.keys.at(parsed, ids, moment) : [];
  const near = (one: number, other: number): boolean => Math.abs(one - other) < 1e-4;
  const keyed: SceneLooks['keyed'] = adapter.keys
    ? {
        at: keysAt,
        here: keysAt.some(at => near(at, timed.seconds)),
        takes: !locked && ids.length > 0 && adapter.keys.takes(parsed, ids, moment),
        toggle: () => {
          const keys = adapter.keys;
          if (keys) {
            const has = keysAt.some(at => near(at, timed.seconds));
            change((was, named) => (has ? keys.remove : keys.set)(was, named.all(ids), moment), pickedOf(ids));
          }
        },
        go: by => {
          const next =
            by > 0
              ? keysAt.find(at => at > timed.seconds + 1e-4)
              : [...keysAt].reverse().find(at => at < timed.seconds - 1e-4);
          if (next !== undefined) {
            seek(next);
          }
        },
      }
    : null;
  const play = (): void => {
    const clip = clips.find(one => one.id === timed.clip);
    if (timed.playing && clip) {
      /* it stops at a moment it can be stopped at */
      const at = stopAt(clip, now.current.timed.seconds);
      put(clip.id, at);
      /* what is selected is marked where it is now */
      viewport.current?.changed();
      setTimed({ clip: clip.id, seconds: at, playing: false });
    } else {
      setTimed(was => ({ ...was, playing: !was.playing }));
    }
  };
  return {
    word: adapter.word,
    unreadable,
    sections,
    section,
    choose: id => {
      setChosen(id);
      host.shell.look(lookName(item.id, 'tab'), id);
    },
    ids,
    rowPressed: (row, event) => {
      props.pick(event.ctrlKey || event.metaKey || event.shiftKey ? pickedOf(toggled(ids, row.key)) : row.key);
    },
    rowMenu: (row, event) => {
      event.preventDefault();
      openMenu(row.key, event.clientX, event.clientY);
    },
    room: room => {
      element.current = room;
    },
    keys: {
      commands: () => menuOf(ids),
      keys: event => {
        if (event.key === 'Escape' && ids.length) {
          props.pick('');
          return true;
        }
        if (event.key === 'f' && !event.ctrlKey && !event.metaKey && !event.altKey) {
          viewport.current?.frame(ids);
          return true;
        }
        const chosenWay = WAYS[0]?.entries.find(one => one.key?.toLowerCase() === event.key.toLowerCase());
        if (chosenWay && !locked && !event.ctrlKey && !event.metaKey && !event.altKey) {
          props.choose?.(chosenWay.id);
          return true;
        }
        if (event.key === ' ' && clips.length) {
          play();
          return true;
        }
        if (event.key === 'k' && keyed?.takes && !event.ctrlKey && !event.metaKey && !event.altKey) {
          keyed.toggle();
          return true;
        }
        return false;
      },
    },
    note,
    summary: adapter.summary(parsed),
    frame: () => {
      lookThrough('');
      viewport.current?.frame(ids);
    },
    cameras: [...(built.current?.cameras.keys() ?? [])].map(id => ({
      id,
      label: id.slice(id.lastIndexOf('/') + 1) || id,
    })),
    through,
    lookThrough,
    clips,
    timed,
    said:
      built.current?.playing?.said?.(timed.clip, timed.seconds) ??
      `${(Math.round(timed.seconds * 100) / 100).toFixed(2)} s`,
    caption: says || (built.current?.playing?.caption?.(timed.clip, timed.seconds) ?? ''),
    keyed,
    play,
    seek,
    clip: id => {
      setSays('');
      put(id, 0);
      viewport.current?.draw();
      setTimed({ clip: id, seconds: 0, playing: false });
    },
    shared,
    follow: id => {
      host.collaboration.follow(item, id);
    },
    others,
    wide,
    resize: event => {
      const from = wide;
      let next = from;
      follow(event, event.currentTarget as HTMLElement, {
        move: dx => {
          next = clamp(Math.round(from + dx), 160, 520);
          setWide(next);
        },
        up: () => {
          host.shell.look(lookName(item.id, 'wide'), next);
          viewport.current?.draw();
        },
      });
    },
  };
}

/** The tool of a format, drawn with the component of the template (opened.tsx), which hands it in. */
export const viewWith =
  ({ SceneView }: { SceneView: <P>(props: SceneShown & { adapter: Adapter<P> }) => VNode }) =>
  <P>(adapter: Adapter<P>): Tool =>
    toolBy(host =>
      host.shell.editor<Box>({
        text: !adapter.holds,
        ...(adapter.follow ? { follow: adapter.follow, asks: true } : {}),
        View: given => SceneView({ ...given, adapter }),
        empty: () => (adapter.holds ? adapter.holds.empty() : { text: adapter.empty() }),
        ways: adapter.viewOnly ? LOOKS : WAYS,
        offers: adapter.offers,
        search: `Search what a ${adapter.word} is made of`,
        add: (box, adding) => {
          try {
            const added = adapter.add(textIn(adapter, box), adding.entry, idsOf(adding.picked));
            putIn(adapter, box, added.text);
            return added.keys[0] ?? '';
          } catch (error) {
            host.problems.failed(adding.item, why(error));
            return adding.picked;
          }
        },
        selection: {
          all: box => adapter.all(adapter.read(textIn(adapter, box))),
          remove: (box, elements) => {
            try {
              putIn(adapter, box, adapter.remove(textIn(adapter, box), elements));
            } catch (error) {
              host.problems.failed(host.shell.document(), why(error));
            }
          },
        },
        sheet: (box, key, sheets) => {
          try {
            const held = textIn(adapter, box);
            return adapter.sheet(held, adapter.read(held), key, sheets, momentOf(sheets.item.id));
          } catch {
            return null;
          }
        },
      }),
    );
