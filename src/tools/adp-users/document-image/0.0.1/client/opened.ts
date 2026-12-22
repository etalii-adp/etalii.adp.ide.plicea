/* What the image's tool is made of beside what it draws (opened.tsx) and the canvas it is worked with on (stage.ts): the
   picture file it reads, the ways to work, what the buttons, the keys and a right click do, saving the image as a file
   of a format, and the Properties of what is drawn on it. */
import type { VNode } from 'preact';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  idsOf,
  KEYS,
  pickedOf,
  pressed,
  SELECT,
  selectEntry,
  slid,
  toolBy,
  typed,
  useHeldSelect,
  wayOfKey,
  type Doing,
  type Item,
  type MenuEntry,
  type PlaneView,
  type Presence,
  type PropSwatches,
  type Shown,
  type Tool,
  type ToolboxGroup,
  type ToolHost,
} from '../../../../../core/client/common/tool/kit';
import {
  fabric,
  FORMAT_LABELS,
  IMAGE_ENDINGS,
  imageInfo,
  isImageName,
  MEDIA_TYPES,
  type ImageFormat,
  type ImageInfo,
} from '../../../../libraries/library-image/0.0.1/client/public';
import { untouched, type Box, type ImageDocument, type Mark, type MarkKind } from '../document';
import { fileOf, type Drawable } from './drawn';
import {
  addMark,
  asItIs,
  changeMark,
  COLOUR_NAMES,
  COLOURS,
  crop,
  isColour,
  MARK_LABELS,
  mirror,
  removeMarks,
  restack,
  shownBox,
  turnedSize,
  turnQuarter,
  type Size,
} from './operations';
import { CROP, Stage, type StageSays } from './stage';

/* what a collaboration of the document lets the tool ask and say, as the page's host has it */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}
type ImageShown = Shown<ImageDocument> & { together?: Together };
type Change = Shown<ImageDocument>['change'];

export const MARK_ICONS: Readonly<Record<MarkKind, string>> = {
  box: 'shape-box',
  oval: 'shape-oval',
  arrow: 'shape-arrow',
  pen: 'pen',
  text: 'text',
};
const drawing = (kind: MarkKind, key: string, hint: string) =>
  ({ id: kind, label: MARK_LABELS[kind], icon: MARK_ICONS[kind], colour: 'orange', key, hint }) as const;
/* the ways to work, as the Toolbox shows them; a way that draws is called by the kind of what it draws */
export const WAYS: readonly ToolboxGroup[] = [
  {
    title: 'Tools',
    entries: [
      selectEntry(
        'Click what is drawn to select it, or drag a frame around several; drag it or its handles to change it',
      ),
      { id: CROP, label: 'Crop', icon: 'crop', colour: 'blue', key: 'C', hint: 'Drag a box over what is to be left' },
    ],
  },
  {
    title: 'Draw',
    entries: [
      drawing('box', 'R', 'Drag from one corner to the other; hold Shift for a square'),
      drawing('oval', 'E', 'Drag from one corner to the other; hold Shift for a circle'),
      drawing('arrow', 'A', 'Drag from where it starts to what it points at'),
      drawing('pen', 'P', 'Draw a line by hand'),
      drawing('text', 'T', 'Click where the text starts and type'),
    ],
  },
];

/* the colour something new is drawn in: the one that was chosen last */
const COLOUR_KEPT = 'image-colour';
const colourKept = (host: ToolHost): string => {
  const kept = host.shell.looked(COLOUR_KEPT);
  return typeof kept === 'string' && isColour(kept) ? kept : COLOURS.red;
};

/* the colours of what is selected: all of it is given the one that is chosen */
function coloursFor(
  host: ToolHost,
  marks: ReadonlyArray<{ readonly id: string; readonly colour: string }>,
  change: Change,
  locked: boolean,
): PropSwatches {
  const [first] = marks;
  return {
    swatch: first?.colour ?? '',
    swatches: COLOUR_NAMES.map(name => [COLOURS[name], name[0].toUpperCase() + name.slice(1), COLOURS[name]] as const),
    differs: marks.some(mark => mark.colour !== first.colour),
    lock: locked,
    set: colour => {
      host.shell.look(COLOUR_KEPT, colour);
      void change(to => {
        for (const { id } of marks) {
          changeMark(to, id, { colour });
        }
      });
    },
  };
}

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith = ({ ImageView }: { ImageView: (props: ImageShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<ImageDocument>({
      View: given =>
        ImageView({
          ...given,
          together: {
            offer: () => host.collaboration.offer(given.item),
            presence: () => host.collaboration.presence(given.item),
            watch: changed => host.collaboration.watch(given.item, changed),
            report: what => {
              host.collaboration.report(given.item, what);
            },
            follow: id => {
              host.collaboration.follow(given.item, id);
            },
          },
        }),
      empty: untouched,
      ways: WAYS,
      selection: {
        all: doc => doc.marks.map(mark => mark.id),
        remove: (doc, elements) => {
          removeMarks(doc, elements);
        },
        several: (doc, elements, { change, locked }) => [
          [
            'Drawings',
            [
              [
                'Colour',
                coloursFor(
                  host,
                  doc.marks.filter(mark => elements.includes(mark.id)),
                  change,
                  locked,
                ),
              ],
            ],
          ],
        ],
      },
      sheet: (doc, element, { change, locked, item }) => {
        const mark = doc.marks.find(one => one.id === element);
        if (!mark) {
          return null;
        }
        const set = (to: Partial<Omit<Mark, 'id' | 'kind'>>): void =>
          void change(changed => {
            changeMark(changed, element, to);
          });
        return {
          icon: MARK_ICONS[mark.kind],
          colour: 'orange',
          title: mark.text?.split('\n')[0] || MARK_LABELS[mark.kind],
          subtitle: `Drawn on ${item.name}`,
          groups: [
            [
              MARK_LABELS[mark.kind],
              [
                ...(mark.text === undefined
                  ? []
                  : ([
                      [
                        'Text',
                        {
                          ...typed(
                            mark.text,
                            text => {
                              if (text.trim()) {
                                set({ text });
                              }
                            },
                            locked,
                          ),
                          long: true,
                        },
                      ],
                    ] as const)),
                ['Colour', coloursFor(host, [mark], change, locked)],
                ...(mark.size === undefined
                  ? []
                  : ([
                      [
                        'Letters',
                        slid(
                          mark.size,
                          4,
                          Math.max(200, Math.ceil(mark.size * 2)),
                          1,
                          size => {
                            const by = size / (mark.size ?? size);
                            set({ size, width: mark.width * by, height: mark.height * by });
                          },
                          locked,
                          { unit: ' px' },
                        ),
                      ],
                    ] as const)),
                ...(mark.line === undefined
                  ? []
                  : ([
                      [
                        'Line',
                        slid(
                          mark.line,
                          1,
                          Math.max(40, Math.ceil(mark.line * 2)),
                          1,
                          line => {
                            set({ line });
                          },
                          locked,
                          { unit: ' px' },
                        ),
                      ],
                    ] as const)),
                ...(mark.kind === 'box' || mark.kind === 'oval'
                  ? ([
                      [
                        'Filled',
                        {
                          ...typed(
                            mark.filled ? 'true' : '',
                            filled => {
                              set({ filled: filled === 'true' });
                            },
                            locked,
                          ),
                          tick: true,
                        },
                      ],
                    ] as const)
                  : []),
              ].map(row => [...row]) as never,
            ],
            !locked && [
              'Change',
              [
                [
                  '',
                  {
                    action: 'Remove',
                    icon: 'x',
                    run: () =>
                      void change(to => {
                        removeMarks(to, [element]);
                      }, ''),
                  },
                ],
              ],
            ],
          ],
        };
      },
    }),
  );

/* ---- the picture file -------------------------------------------------------------------------------------------- */

/* a picture file as it is read: what it is, and the picture itself */
interface Reading {
  readonly path: string;
  readonly info?: ImageInfo;
  readonly picture?: HTMLImageElement;
  readonly failed?: boolean;
}
/* Reads the picture file a document names. Another name reads another file, and the file is let go when the tool is
   left. */
function useFile(host: ToolHost, item: Item, path: string): Reading {
  const [reading, setReading] = useState<Reading>({ path });
  useEffect(() => {
    let left = false;
    let address = '';
    setReading({ path });
    if (!path) {
      return;
    }
    const read = async (): Promise<Reading> => {
      const bytes = await host.hierarchy.bytes(item, path);
      const info = imageInfo(bytes);
      if (!info || left) {
        return { path, failed: true };
      }
      address = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: MEDIA_TYPES[info.format] }));
      const picture = new Image();
      picture.src = address;
      await picture.decode();
      return { path, info, picture };
    };
    read()
      .catch((): Reading => ({ path, failed: true }))
      .then(
        now => {
          if (left) {
            URL.revokeObjectURL(address);
          } else {
            setReading(now);
          }
        },
        () => undefined,
      );
    return () => {
      left = true;
      URL.revokeObjectURL(address);
    };
  }, [item.id, path]);
  return reading.path === path ? reading : { path };
}

/* how large a picture this page does not have is taken to be: as large as what is cropped of it and drawn on it says */
const UNKNOWN: Size = { width: 960, height: 600 };
function guessedSize(doc: Drawable): Size {
  const reach = (across: boolean): number =>
    Math.max(
      across ? UNKNOWN.width : UNKNOWN.height,
      doc.crop ? (across ? doc.crop.x + doc.crop.width : doc.crop.y + doc.crop.height) : 0,
      ...doc.marks.map(mark => Math.ceil(across ? mark.x + mark.width / 2 : mark.y + mark.height / 2) + 20),
    );
  return turnedSize({ width: reach(true), height: reach(false) }, doc.turn);
}

/* the formats an image is saved in, in the order of the menu */
const FORMATS: ReadonlyArray<readonly [format: ImageFormat, ending: string, sub?: string]> = [
  ['png', '.png'],
  ['jpeg', '.jpg'],
  ['bmp', '.bmp'],
  ['gif', '.gif', '256 colours, a still picture'],
];

/* ---- the view ---------------------------------------------------------------------------------------------------- */

/* how a person looks at the image in this browser: the middle of the room on the picture, and the zoom */
interface Look {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}
/* how far an arrow key moves what is selected, and with Shift held */
const NUDGES: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
const FAR = 10;

/* what ImageView shows and what its events do, worked out before it is drawn */
export function useImage(props: ImageShown) {
  const { host, item, picked, pick, locked, change, choose, up, together } = props;
  const doc = props.doc ?? untouched();
  const way = props.way ?? SELECT;
  const path = doc.image;
  /* asked for another picture file than the one it shows */
  const [choosing, setChoosing] = useState(false);
  const reading = useFile(host, item, path);
  const { info, picture } = reading;
  const failed = !!reading.failed;
  const size = useMemo(
    (): Size => (picture ? { width: picture.naturalWidth, height: picture.naturalHeight } : guessedSize(doc)),
    [picture, picture ? null : doc],
  );
  const whole = turnedSize(size, doc.turn);
  const ready = !!picture || failed;
  const draws = !(info?.moves && asItIs(doc));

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
  const [stage, setStage] = useState<Stage>();
  const [view, setView] = useState<PlaneView>({ k: 1, x: 0, y: 0 });
  const key = `image-${item.id}`;
  /* a change that was refused leaves what is drawn where it was before it */
  const edit: Change = async (by, marks) => {
    await change(by, marks);
    stage?.again();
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
    changed: marks =>
      void edit(to => {
        for (const [id, now] of marks) {
          changeMark(to, id, now);
        }
      }),
    drew: mark => {
      let id = '';
      void edit(
        to => void (id = addMark(to, mark)),
        () => (mark.kind === 'pen' ? '' : id),
      );
      /* one after another is drawn with the pen; anything else is placed and scaled next */
      if (mark.kind !== 'pen') {
        choose?.(SELECT);
      }
    },
    cropped: (box: Box) => {
      if (!picture) {
        choose?.(SELECT);
        return;
      }
      let some = true;
      void edit(to => void (some = crop(to, whole, box))).then(() => {
        if (some) {
          choose?.(SELECT);
        }
      });
    },
    wrote: (id, now) => {
      if (!now.text) {
        void edit(to => {
          removeMarks(to, [id]);
        }, '');
      } else if (doc.marks.find(mark => mark.id === id)?.text !== now.text) {
        void edit(to => {
          changeMark(to, id, now);
        });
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
  }, [item.id, ready, choosing || !path]);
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

  const no = locked ? 'The image cannot be changed.' : null;
  /* what is drawn goes along when the picture is turned, which takes the size of the picture */
  const noTurn = no ?? (picture ? null : 'The picture file is not here.');
  const turn = (right: boolean): void =>
    void edit(to => {
      turnQuarter(to, whole, right);
    });
  const flip = (down: boolean): void =>
    void edit(to => {
      mirror(to, whole, down);
    });
  const uncrop = (): void => void edit(to => void crop(to, whole));

  /* ---- saving ---- */
  const [saving, setSaving] = useState(false);
  const saveAs = async (format: ImageFormat, ending: string): Promise<void> => {
    if (!picture) {
      return;
    }
    setSaving(true);
    try {
      const saved = await host.hierarchy.addFile(item, item.name + ending, await fileOf(doc, picture, format));
      if (saved) {
        host.shell.toast(`Saved as ${saved}`);
      }
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      host.problems.failed(item, `The image was not saved as a ${FORMAT_LABELS[format]} file: ${why}.`);
    } finally {
      setSaving(false);
    }
  };
  const noSave = !picture ? 'The picture file is not here.' : (no ?? (saving ? 'The image is being saved.' : null));
  const saves: MenuEntry[] = FORMATS.map(([format, ending, sub]) => ({
    label: FORMAT_LABELS[format],
    ...(sub ? { sub } : {}),
    icon: 'image',
    disabled: noSave,
    action: () => void saveAs(format, ending),
  }));

  /* ---- the menu and the keys ---- */
  const removeSelected = (ids: readonly string[]): void =>
    void edit(to => {
      removeMarks(to, ids);
    }, '');
  const stack = (ids: readonly string[], front: boolean): void =>
    void edit(to => {
      restack(to, ids, front);
    });
  const markEntries = (ids: readonly string[]): MenuEntry[] => {
    const text = ids.length === 1 && doc.marks.find(mark => mark.id === ids[0])?.kind === 'text';
    return [
      text && {
        label: 'Edit Text',
        icon: 'text',
        shortcut: KEYS.rename,
        disabled: no,
        action: () => stage?.write(ids[0]),
      },
      {
        label: 'To Front',
        icon: 'up',
        shortcut: KEYS.toFront,
        disabled: no,
        action: () => {
          stack(ids, true);
        },
      },
      {
        label: 'To Back',
        icon: 'down',
        shortcut: KEYS.toBack,
        disabled: no,
        action: () => {
          stack(ids, false);
        },
      },
      {
        label: ids.length > 1 ? `Delete ${ids.length} Selected` : 'Delete',
        icon: 'trash',
        shortcut: KEYS.remove,
        disabled: no,
        action: () => {
          removeSelected(ids);
        },
      },
      '-',
    ];
  };
  const entry = (label: string, icon: string, action: () => void, why = no): MenuEntry => ({
    label,
    icon,
    action,
    disabled: why,
  });
  const menu = (event: MouseEvent): void => {
    event.preventDefault();
    const on = stage?.under(event);
    const ids = on ? (selected.includes(on) ? selected : [on]) : [];
    if (on && !selected.includes(on)) {
      pick(on);
    }
    const offered = together?.offer();
    host.shell.menu(
      [
        ...(ids.length ? markEntries(ids) : []),
        entry(
          'Turn Left',
          'turn-left',
          () => {
            turn(false);
          },
          noTurn,
        ),
        entry(
          'Turn Right',
          'turn-right',
          () => {
            turn(true);
          },
          noTurn,
        ),
        entry(
          'Mirror Left and Right',
          'mirror',
          () => {
            flip(false);
          },
          noTurn,
        ),
        entry(
          'Mirror Top and Bottom',
          'mirror-down',
          () => {
            flip(true);
          },
          noTurn,
        ),
        doc.crop && entry('Remove Crop', 'crop', uncrop),
        doc.adjust.brightness || doc.adjust.contrast || doc.adjust.saturation || doc.effect !== 'none'
          ? entry('Take the Colours Back', 'rollback', () => {
              void edit(to => {
                const { adjust, effect } = untouched();
                Object.assign(to, { adjust, effect });
              });
            })
          : null,
        '-',
        { label: 'Save Image As', icon: 'download', submenu: saves, disabled: noSave },
        entry('Choose Another Image', 'image', () => {
          setChoosing(true);
        }),
        ...(offered ? (['-', offered] as const) : []),
      ],
      event.clientX,
      event.clientY,
    );
  };
  const keys = {
    fields: true,
    keys: (event: KeyboardEvent): boolean => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        return false;
      }
      if (event.key === 'Escape') {
        if (!stage?.giveUp()) {
          if (way === SELECT) {
            pick('');
          } else {
            choose?.(SELECT);
          }
        }
        return true;
      }
      if (locked) {
        return false;
      }
      if (selected.length) {
        if (pressed(event, KEYS.remove)) {
          removeSelected(selected);
          return true;
        }
        if (pressed(event, KEYS.toFront) || pressed(event, KEYS.toBack)) {
          stack(selected, pressed(event, KEYS.toFront));
          return true;
        }
        if (pressed(event, KEYS.rename) && doc.marks.find(mark => mark.id === selected[0])?.kind === 'text') {
          stage?.write(selected[0]);
          return true;
        }
        const nudge = event.ctrlKey || event.metaKey || event.altKey ? undefined : NUDGES[event.key];
        if (nudge) {
          const [dx, dy] = nudge.map(by => by * (event.shiftKey ? FAR : 1));
          void edit(to => {
            for (const mark of to.marks) {
              if (selected.includes(mark.id)) {
                changeMark(to, mark.id, { x: mark.x + dx, y: mark.y + dy });
              }
            }
          });
          return true;
        }
      }
      const to = wayOfKey(event, WAYS);
      if (to) {
        choose?.(to);
        return true;
      }
      return false;
    },
  };

  /* another picture file: the document names it, and what is cropped and drawn stays where it is */
  const setImage = (image: string): void => {
    void (image === path ? Promise.resolve() : change(to => void (to.image = image))).then(() => {
      setChoosing(false);
    });
  };

  const box = shownBox(way === CROP ? {} : (doc as { crop?: Box }), whole);
  return {
    ready,
    failed,
    choosing: !path || choosing,
    leaveChoosing: path
      ? () => {
          setChoosing(false);
        }
      : undefined,
    setImage,
    /* what shows of the picture, and the picture itself where the page shows it because it moves */
    box,
    moving: picture && !draws ? picture.src : undefined,
    says: `${doc.crop?.width ?? whole.width} × ${doc.crop?.height ?? whole.height}`,
    format: info && FORMAT_LABELS[info.format],
    room,
    element,
    stage,
    view,
    way,
    cropped: !!doc.crop,
    no,
    noTurn,
    turn,
    flip,
    uncrop,
    noSave,
    saveMenu: (event: MouseEvent): void => {
      const at = (event.currentTarget as HTMLElement).getBoundingClientRect();
      host.shell.menu(saves, at.left, at.bottom + 4);
    },
    menu,
    keys,
    shared,
    frameOf: (id: string) => stage?.frameOf(id),
    follow: (id: string | null) => {
      together?.follow(id);
    },
    up,
  };
}

/* ---- choosing a picture file --------------------------------------------------------------------------------------- */

/* the largest file that is added from the computer, as the storage takes it */
const MOST_BYTES = 100 * 1024 * 1024;

/* the picture files of the project, and adding one from the computer */
export function useChooser(host: ToolHost, item: Item, set: (path: string) => void) {
  const [files, setFiles] = useState<readonly string[] | undefined>();
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  useEffect(() => {
    let left = false;
    Promise.all(IMAGE_ENDINGS.map(ending => host.hierarchy.filesEnding(item, ending).catch(() => []))).then(
      found => {
        if (!left) {
          setFiles([...new Set(found.flat())].sort((a, b) => a.localeCompare(b)));
        }
      },
      () => undefined,
    );
    return () => {
      left = true;
    };
  }, [item.id]);
  const add = useCallback(
    async (file: File | undefined): Promise<void> => {
      if (!file) {
        return;
      }
      if (!isImageName(file.name)) {
        host.problems.failed(item, `${file.name} is no PNG, JPEG, BMP or GIF file.`);
        return;
      }
      if (file.size > MOST_BYTES) {
        host.problems.failed(item, `${file.name} is larger than 100 MB, and is not added.`);
        return;
      }
      setBusy(true);
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (!imageInfo(bytes)) {
          host.problems.failed(item, `${file.name} is no PNG, JPEG, BMP or GIF picture, whatever its name says.`);
          return;
        }
        const path = await host.hierarchy.addFile(item, file.name, bytes);
        if (path) {
          set(path);
        }
      } finally {
        setBusy(false);
      }
    },
    [item.id, set],
  );
  return {
    files,
    busy,
    over,
    add,
    dragged: (event: DragEvent): void => {
      if (event.dataTransfer?.types.includes('Files')) {
        event.preventDefault();
        setOver(true);
      }
    },
    away: () => {
      setOver(false);
    },
    dropped: (event: DragEvent): void => {
      event.preventDefault();
      setOver(false);
      void add(event.dataTransfer?.files[0]);
    },
  };
}
