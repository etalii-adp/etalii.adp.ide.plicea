/* What the image editor does: drawing, cropping, its tools and saving. */
import type { ImageShown } from './opened';
import { type DrawnImage, madeOf } from './drawn-image';
import { FORMAT_LABELS } from '../../../../libraries/library-image/0.0.1/client/public';
import type { EarlierImage } from '../format/earlier';
import { useImageState } from './use-image/image-state';
import { useImageOperations } from './use-image/image-operations';

/* what ImageView shows and what its events do, worked out before it is drawn */
export function useImage(props: ImageShown): DrawnImage {
  const imageState = useImageState(props);
  const {
    whole,
    worked,
    host,
    item,
    none,
    doc,
    no,
    stage,
    together,
    way,
    session,
    ready,
    picture,
    draws,
    room,
    element,
    view,
    shared,
    up,
  } = imageState;
  const { box, turn, flip, uncrop, noSave, saves, menu, keys, file, over, noReplace, replace, setOver } =
    useImageOperations(props, imageState);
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
