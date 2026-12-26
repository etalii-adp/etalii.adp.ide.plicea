/* What is handed to the drawing of an image, and the file formats it is saved in. */
import type { ImageFormat } from '../../../../libraries/library-image/0.0.1/client/public';
import { type Box, untouched } from '../document';
import type { NoPicture } from './sessions';
import type { RefObject } from 'preact';
import type { Stage } from './stage-class';
import type { Item, PlaneView, Presence, ToolHost } from '../../../../../core/client/common/tool/kit';
import type { EarlierImage } from '../format/earlier';
import { pictureIn } from './opened';
import { fileOf } from './drawn';

/* the formats an image is saved in, in the order of the menu */
export const FORMATS: ReadonlyArray<readonly [format: ImageFormat, ending: string, sub?: string]> = [
  ['png', '.png'],
  ['jpeg', '.jpg'],
  ['bmp', '.bmp'],
  ['gif', '.gif', '256 colours, a still picture'],
];

/* what is shown of an image before its file is read */
export const NOTHING = untouched();
/* the largest picture that is taken from the computer, as the storage writes it */
export const MOST_BYTES = 64 * 1024 * 1024;

/* ---- the view ---------------------------------------------------------------------------------------------------- */

/* how a person looks at the image in this browser: the middle of the room on the picture, and the zoom */
export interface Look {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}
/* how far an arrow key moves what is selected, and with Shift held */
export const NUDGES: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
export const FAR = 10;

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

/* Makes a picture file of an image of the first version, with what was done to it and drawn on it, beside the picture it
   names; both stay as they are. */
export async function madeOf(host: ToolHost, item: Item, image: EarlierImage): Promise<void> {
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
