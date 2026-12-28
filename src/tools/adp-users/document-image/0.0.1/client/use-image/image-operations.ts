/* What a person does with a picture: turning, cropping, saving and replacing it, by menus and keys. */
import { changeMark, crop, mirror, restack, shownBox, turnQuarter } from '../../format/operations';
import { type Dispatch, type StateUpdater, useRef, useState } from 'preact/hooks';
import { FORMAT_LABELS, type ImageFormat, imageInfo } from '../../../../../libraries/library-image/0.0.1/client/public';
import { fileOf } from '../drawn';
import { KEYS, type MenuEntry, SELECT, pressed, wayOfKey } from '../../../../../../core/client/portal/tool/kit';
import { FAR, FORMATS, MOST_BYTES, NUDGES } from '../drawn-image';
import { nth } from '../../../../../../core/platform/present';
import { type Box, untouched } from '../../document';
import { type ImageShown, WAYS } from '../opened';
import { base64Of } from '../../../../../../core/platform/texts/base64';
import { CROP } from '../stage';
import type { ImageState } from './image-state';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface ImageOperations {
  readonly box: Box;
  readonly turn: (right: boolean) => void;
  readonly flip: (down: boolean) => void;
  readonly uncrop: () => void;
  readonly noSave: 'Nothing can be added here.' | 'The image is being saved.' | null;
  readonly saves: MenuEntry[];
  readonly menu: (event: MouseEvent) => void;
  readonly keys: { fields: boolean; keys: (event: KeyboardEvent) => boolean };
  readonly file: RefObject<HTMLInputElement | null>;
  readonly over: boolean;
  readonly noReplace: 'The picture cannot be replaced.' | null;
  readonly replace: (given: File | undefined) => Promise<void>;
  readonly setOver: Dispatch<StateUpdater<boolean>>;
}

/** What a person does with a picture: turning, cropping, saving and replacing it, by menus and keys. */
export function useImageOperations(
  props: ImageShown,
  {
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
  }: ImageState,
): ImageOperations {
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
  return { box, turn, flip, uncrop, noSave, saves, menu, keys, file, over, noReplace, replace, setOver };
}
