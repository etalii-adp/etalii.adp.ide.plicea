/* What the image editor does: drawing, cropping, its tools and saving. */
import { type ImageShown, WAYS, colourKept, useSession } from './opened';
import { type DrawnImage, FAR, FORMATS, type Look, MOST_BYTES, NOTHING, NUDGES, madeOf } from './drawn-image';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Stage } from './stage-class';
import {
  KEYS,
  type MenuEntry,
  type PlaneView,
  SELECT,
  idsOf,
  pickedOf,
  pressed,
  useHeldSelect,
  wayOfKey,
} from '../../../../../core/client/portal/tool/kit';
import {
  MARK_LABELS,
  type Size,
  addMark,
  changeMark,
  crop,
  mirror,
  removeMarks,
  restack,
  shownBox,
  turnQuarter,
  turnedSize,
} from './operations';
import { type Box, type ImageDocument, untouched } from '../document';
import { CROP, type StageSays } from './stage';
import {
  FORMAT_LABELS,
  type ImageFormat,
  fabric,
  imageInfo,
} from '../../../../libraries/library-image/0.0.1/client/public';
import { fileOf } from './drawn';
import { base64Of } from '../../../../../core/platform/texts/base64';
import type { EarlierImage } from '../format/earlier';
import { nth } from '../../../../../core/platform/present';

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
        action: () => stage?.write(nth(ids, 0)),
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
          stage?.write(nth(selected, 0));
          return true;
        }
        const nudge = event.ctrlKey || event.metaKey || event.altKey ? undefined : NUDGES[event.key];
        if (nudge) {
          const [dx = 0, dy = 0] = nudge.map(by => by * (event.shiftKey ? FAR : 1));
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

  const box = shownBox(way === CROP ? {} : doc, whole);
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
