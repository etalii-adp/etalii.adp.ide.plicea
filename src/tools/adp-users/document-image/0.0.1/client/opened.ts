/* What the image's tool is made of beside what it draws (opened.tsx) and the canvas it is worked with on (stage.ts): reading
   and writing the picture file, the ways to work, what the buttons, the keys and a right click do, saving a copy in
   another format, and the Properties of what is drawn on it. */
import type { RefObject } from 'preact';
import type { VNode } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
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
  imageInfo,
  jpegParts,
  keptOf,
  MEDIA_TYPES,
  type ImageFormat,
} from '../../../../libraries/library-image/0.0.1/client/public';
import { base64Of, bytesOf } from '../../../../../core/platform/base64';
import { MOST_SHARED, REDUCED, untouched, type Box, type ImageDocument, type Mark, type MarkKind } from '../document';
import { earlierImage, type EarlierImage } from '../format/earlier';
import { fileOf } from './drawn';
import {
  addMark,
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
import { sessionNow, sessionOf, type Making, type NoPicture, type Picture, type Session } from './sessions';
import { CROP, Stage, type StageSays } from './stage';

/* what a collaboration of the document lets the tool ask and say, as the page's host has it */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}
/* the document as the page hands it over: the picture file, as one text in base64 */
export interface ImageFile {
  text: string;
}
export type ImageShown = Shown<ImageFile> & { together?: Together };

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
  session: Session,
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
      session.change(to => {
        for (const { id } of marks) {
          changeMark(to, id, { colour });
        }
      }, 'Colour drawing');
    },
  };
}

/* what is drawn on the image that is open */
const marksNow = (host: ToolHost): readonly Mark[] => sessionNow(host.shell.document())?.worked?.doc.marks ?? [];

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith = ({ ImageView }: { ImageView: (props: ImageShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<ImageFile>({
      text: true,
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
      empty: () => ({ text: '' }),
      ways: WAYS,
      selection: {
        all: () => marksNow(host).map(mark => mark.id),
        remove: (_file, elements) => {
          /* the change puts the picture into its file itself: the text it is handed is left as it is */
          sessionNow(host.shell.document())?.change(doc => {
            removeMarks(doc, elements);
          }, 'Remove drawings');
        },
        several: (_file, elements, { locked, item }) => {
          const session = sessionNow(item);
          return [
            session && [
              'Drawings',
              [
                [
                  'Colour',
                  coloursFor(
                    host,
                    marksNow(host).filter(mark => elements.includes(mark.id)),
                    session,
                    locked || !!session.fixed,
                  ),
                ],
              ],
            ],
          ];
        },
      },
      sheet: (_file, element, { locked: held, item }) => {
        const session = sessionNow(item);
        const mark = session?.worked?.doc.marks.find(one => one.id === element);
        if (!session || !mark) {
          return null;
        }
        const locked = held || !!session.fixed;
        const set = (to: Partial<Omit<Mark, 'id' | 'kind'>>): void => {
          session.change(
            changed => {
              changeMark(changed, element, to);
            },
            'Change drawing',
            `${element} ${Object.keys(to).join()}`,
          );
        };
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
                ['Colour', coloursFor(host, [mark], session, locked)],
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
                    run: () => {
                      session.change(to => {
                        removeMarks(to, [element]);
                      }, 'Remove drawing');
                    },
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

/* the picture some bytes hold, decoded by the browser */
async function pictureIn(bytes: Uint8Array): Promise<Picture | NoPicture> {
  const info = imageInfo(bytes);
  if (!info) {
    const image = earlierImage(bytes);
    return image ? { is: 'earlier', image } : { is: bytes.length ? 'unknown' : 'empty' };
  }
  const picture = new Image();
  /* kept for as long as the page is open, since a picture that moves is read from it again and again */
  picture.src = URL.createObjectURL(new Blob([bytes as BlobPart], { type: MEDIA_TYPES[info.format] }));
  try {
    await picture.decode();
  } catch {
    URL.revokeObjectURL(picture.src);
    return { is: 'broken' };
  }
  return { bytes, info, picture, kept: keptOf(bytes), reduced: info.format === 'jpeg' && isReduced(bytes) };
}
const isReduced = (bytes: Uint8Array): boolean =>
  [...jpegParts(bytes)].some(
    ({ mark, at, length }) => mark === 0xfe && new TextDecoder().decode(bytes.subarray(at, at + length)) === REDUCED,
  );
const making: Making = {
  read: text => pictureIn(bytesOf(text)),
  write: async worked => base64Of(await fileOf(worked, worked.format)),
};

/* The image of an item, with its file as it is now, drawn again whenever what shows of it is another. */
function useSession({ host, item, doc, together }: ImageShown, refused: () => void): Session {
  const session = sessionOf(host, item, making);
  const [, again] = useState(0);
  const text = doc?.text ?? '';
  const onRefused = useRef(refused);
  onRefused.current = refused;
  useEffect(
    () =>
      session.watch(no => {
        again(count => count + 1);
        if (no) {
          onRefused.current();
        }
      }),
    [session],
  );
  /* a page that is a guest's offers no sharing of its own, and sends what it changes to the host */
  const guest = !!together?.presence() && !together.offer();
  useLayoutEffect(() => {
    session.most = guest ? MOST_SHARED : Infinity;
    session.see(host, item, text);
  }, [session, text, guest]);
  return session;
}

/* the formats an image is saved in, in the order of the menu */
const FORMATS: ReadonlyArray<readonly [format: ImageFormat, ending: string, sub?: string]> = [
  ['png', '.png'],
  ['jpeg', '.jpg'],
  ['bmp', '.bmp'],
  ['gif', '.gif', '256 colours, a still picture'],
];

/* what is shown of an image before its file is read */
const NOTHING = untouched();
/* the largest picture that is taken from the computer, as the storage writes it */
const MOST_BYTES = 64 * 1024 * 1024;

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

/* what Image is drawn with (useImage) */
export interface DrawnImage {
  ready: boolean;
  none: NoPicture | undefined;
  note: string | undefined;
  box: Box;
  moving: string | undefined;
  says: string;
  format: string | undefined;
  room: RefObject<HTMLDivElement | null>;
  element: RefObject<HTMLDivElement | null>;
  stage: Stage | undefined;
  view: PlaneView;
  way: string;
  cropped: boolean;
  no: string | null;
  turn: (right: boolean) => void;
  flip: (down: boolean) => void;
  uncrop: () => void;
  noSave: string | null;
  saveMenu: (event: MouseEvent) => void;
  menu: (event: MouseEvent) => void;
  keys: { fields: boolean; keys: (event: KeyboardEvent) => boolean };
  file: RefObject<HTMLInputElement | null>;
  over: boolean;
  noReplace: string | null;
  ask: () => void;
  given: (event: Event & { currentTarget: HTMLInputElement }) => void;
  dragged: (event: DragEvent) => void;
  away: () => void;
  dropped: (event: DragEvent) => void;
  makePicture: (image: EarlierImage) => void;
  shared: Presence | null;
  frameOf: (id: string) => Box | undefined;
  follow: (id: string | null) => void;
  up: (() => void) | undefined;
}

/* what ImageView shows and what its events do, worked out before it is drawn */
export function useImage(props: ImageShown): DrawnImage {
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
  const turn = (right: boolean): void => {
    edit(to => {
      turnQuarter(to, whole, right);
    }, 'Turn image');
  };
  const flip = (down: boolean): void => {
    edit(to => {
      mirror(to, whole, down);
    }, 'Mirror image');
  };
  const uncrop = (): void => {
    edit(to => {
      crop(to, whole);
    }, 'Remove crop');
  };

  /* ---- saving ---- */
  const [saving, setSaving] = useState(false);
  const saveAs = async (format: ImageFormat, ending: string): Promise<void> => {
    if (!worked) {
      return;
    }
    setSaving(true);
    try {
      const saved = await host.hierarchy.addFile(item, item.name + ending, await fileOf(worked, format));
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
  const noSave = props.locked ? 'Nothing can be added here.' : saving ? 'The image is being saved.' : null;
  const saves: MenuEntry[] = FORMATS.map(([format, ending, sub]) => ({
    label: FORMAT_LABELS[format],
    ...(sub ? { sub } : {}),
    icon: 'image',
    disabled: noSave,
    action: () => void saveAs(format, ending),
  }));

  /* a picture that moves may be replaced, where its file may be written at all */
  const noReplace =
    props.locked || worked?.from.reduced || none?.is === 'earlier' ? 'The picture cannot be replaced.' : null;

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
  const stack = (ids: readonly string[], front: boolean): void => {
    edit(to => {
      restack(to, ids, front);
    }, 'Restack drawing');
  };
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
          no,
        ),
        entry(
          'Turn Right',
          'turn-right',
          () => {
            turn(true);
          },
          no,
        ),
        entry(
          'Mirror Left and Right',
          'mirror',
          () => {
            flip(false);
          },
          no,
        ),
        entry(
          'Mirror Top and Bottom',
          'mirror-down',
          () => {
            flip(true);
          },
          no,
        ),
        doc.crop && entry('Remove Crop', 'crop', uncrop),
        doc.adjust.brightness || doc.adjust.contrast || doc.adjust.saturation || doc.effect !== 'none'
          ? entry('Take the Colours Back', 'rollback', () => {
              edit(to => {
                const { adjust, effect } = untouched();
                Object.assign(to, { adjust, effect });
              }, 'Take colours back');
            })
          : null,
        '-',
        { label: 'Save Image As', icon: 'download', submenu: saves, disabled: noSave },
        entry(
          'Replace Picture',
          'image',
          () => {
            file.current?.click();
          },
          noReplace,
        ),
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
          edit(to => {
            for (const mark of to.marks) {
              if (selected.includes(mark.id)) {
                changeMark(to, mark.id, { x: mark.x + dx, y: mark.y + dy });
              }
            }
          }, 'Move drawing');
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

  /* ---- another picture in the place of this one, from the computer ---- */
  const file = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const replace = async (given: File | undefined): Promise<void> => {
    if (!given || noReplace) {
      return;
    }
    if (given.size > MOST_BYTES) {
      host.problems.failed(item, `${given.name} is larger than 64 MB, and is not taken.`);
      return;
    }
    const bytes = new Uint8Array(await given.arrayBuffer());
    if (!imageInfo(bytes) || !(await session.replace(base64Of(bytes)))) {
      host.problems.failed(item, `${given.name} is no PNG, JPEG, BMP or GIF picture that can be shown.`);
    }
  };

  const box = shownBox(way === CROP ? {} : (doc as { crop?: Box }), whole);
  return {
    ready,
    /* what the file is where it is no picture that can be shown */
    none,
    note: session.fixed,
    /* what shows of the picture, and the picture itself where the page shows it because it moves */
    box,
    moving: picture && !draws ? picture.src : undefined,
    says: `${doc.crop?.width ?? whole.width} × ${doc.crop?.height ?? whole.height}`,
    format: worked && FORMAT_LABELS[worked.format],
    room,
    element,
    stage,
    view,
    way,
    cropped: !!doc.crop,
    no,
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
    file,
    over,
    noReplace,
    ask: () => {
      file.current?.click();
    },
    given: (event: Event & { currentTarget: HTMLInputElement }): void => {
      const [first] = event.currentTarget.files ?? [];
      void replace(first);
      event.currentTarget.value = '';
    },
    dragged: (event: DragEvent): void => {
      if (event.dataTransfer?.types.includes('Files') && !noReplace) {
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
      void replace(event.dataTransfer?.files[0]);
    },
    /* a picture file made of an image of the first version of the tool, beside it */
    makePicture: (image: EarlierImage): void => void madeOf(host, item, image),
    shared,
    frameOf: (id: string) => stage?.frameOf(id),
    follow: (id: string | null) => {
      together?.follow(id);
    },
    up,
  };
}

/* Makes a picture file of an image of the first version, with what was done to it and drawn on it, beside the picture it
   names; both stay as they are. */
async function madeOf(host: ToolHost, item: Item, image: EarlierImage): Promise<void> {
  try {
    const from = await pictureIn(await host.hierarchy.bytes(item, image.image));
    if ('is' in from) {
      throw new Error(`"${image.image}" is no picture that can be shown`);
    }
    const { image: _, ...doc } = image;
    const { format } = from.info;
    const ending = FORMATS.find(([one]) => one === format)?.[1] ?? '.png';
    const made = await host.hierarchy.addFile(item, item.name + ending, await fileOf({ from, doc }, format));
    if (made) {
      host.shell.toast(`Made ${made}. Add it as an image from its context menu in the Explorer.`);
    }
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    host.problems.failed(item, `No picture file was made: ${why}.`);
  }
}
