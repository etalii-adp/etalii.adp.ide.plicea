/* Adding a picture to read: one from this computer, chosen or dropped, which is copied beside the document, or one the
   project has already. */
import { useEffect, useState } from 'preact/hooks';
import { isPicture, PICTURE_ENDINGS, readFrom } from '../model/pictures';
import { sizeOf } from './picture';
import type { Signs } from './use-signs';

/* the largest file that is added, as the storage takes it */
const MOST_BYTES = 100 * 1024 * 1024;
export const ACCEPTS = [...PICTURE_ENDINGS, 'image/png', 'image/jpeg', 'image/webp', 'image/gif'].join(',');

export interface Adding {
  readonly busy: boolean;
  readonly over: boolean;
  readonly add: (files: ArrayLike<File> | null | undefined) => Promise<void>;
  readonly take: (path: string) => void;
  readonly dragged: (event: DragEvent) => void;
  readonly away: (event: DragEvent) => void;
  readonly dropped: (event: DragEvent) => void;
}
export function useAdding(signs: Signs): Adding {
  const { host, item, text, seen, locked, change, showed } = signs;
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  /* a text without a picture, or whose picture is gone, gets the one that is added */
  const waits = text && !text.pieces && (!text.picture || seen === 'gone') ? text.id : undefined;
  const put = async (path: string, size: [number, number] | undefined, into: string | undefined): Promise<void> => {
    let id = '';
    await change(
      now => {
        id = readFrom(now, path, size, into);
      },
      () => '',
    );
    showed(id);
  };
  const add = async (files: ArrayLike<File> | null | undefined): Promise<void> => {
    if (!files?.length || locked || busy) {
      return;
    }
    setBusy(true);
    let into = waits;
    try {
      for (const file of Array.from(files)) {
        const size = isPicture(file.name) ? await sizeOf(file) : undefined;
        if (!size) {
          host.problems.failed(item, `${file.name} is no picture that can be read here. Use a PNG, JPEG, WebP or GIF file.`);
        } else if (file.size > MOST_BYTES) {
          host.problems.failed(item, `${file.name} is larger than 100 MB, and is not added.`);
        } else {
          const path = await host.hierarchy.addFile(item, file.name, new Uint8Array(await file.arrayBuffer()));
          if (path) {
            await put(path, size, into);
            into = undefined;
          }
        }
      }
    } finally {
      setBusy(false);
    }
  };
  return {
    busy,
    over,
    add,
    take: path => {
      void put(path, undefined, waits);
    },
    dragged: event => {
      if (!locked && event.dataTransfer?.types.includes('Files')) {
        event.preventDefault();
        setOver(true);
      }
    },
    away: event => {
      if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) {
        setOver(false);
      }
    },
    dropped: event => {
      if (event.dataTransfer?.types.includes('Files')) {
        event.preventDefault();
        setOver(false);
        void add(event.dataTransfer.files);
      }
    },
  };
} // prettier-ignore
/** The pictures the project has, by their paths from the folder of the document. */
export function usePictures({ host, item }: Signs): readonly string[] {
  const [paths, setPaths] = useState<readonly string[]>([]);
  useEffect(() => {
    let here = true;
    void Promise.all(PICTURE_ENDINGS.map(ending => host.hierarchy.filesEnding(item, ending).catch(() => []))).then(
      found => {
        if (here) {
          setPaths([...new Set(found.flat())].sort((a, b) => a.localeCompare(b)));
        }
      },
    );
    return () => {
      here = false;
    };
  }, [item.id]);
  return paths;
}
