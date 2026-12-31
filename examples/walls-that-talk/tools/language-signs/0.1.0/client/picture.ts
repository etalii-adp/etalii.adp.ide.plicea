/* The picture of a text on the page: read from the file beside the document once, shown as it is, and held as grays to
   find the signs in it. */
import { useEffect, useState } from 'preact/hooks';
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import type { Box } from '../document';
import { findSigns, type FoundSigns, type Gray, inkIn, smaller } from '../model/find';
import { lookOf } from '../model/look';
import { traced } from '../model/trace';

export interface Seen {
  readonly url: string;
  readonly wide: number;
  readonly high: number;
  readonly gray: Gray;
}
const TYPES: Readonly<Record<string, string>> = { png: 'image/png', webp: 'image/webp', gif: 'image/gif' };
/** How large a file from the computer is as a picture, or nothing where the browser cannot read it as one. */
export async function sizeOf(file: Blob): Promise<[number, number] | undefined> {
  try {
    const bitmap = await createImageBitmap(file);
    const size: [number, number] = [bitmap.width, bitmap.height];
    bitmap.close();
    return size;
  } catch {
    return undefined;
  }
}
const held = new Map<string, Promise<Seen>>();
async function seenOf(host: ToolHost, item: Item, path: string): Promise<Seen> {
  const bytes = await host.hierarchy.bytes(item, path);
  const type = TYPES[path.split('.').pop()?.toLowerCase() ?? ''] ?? 'image/jpeg';
  const blob = new Blob([new Uint8Array(bytes)], { type });
  const bitmap = await createImageBitmap(blob);
  const room = new OffscreenCanvas(bitmap.width, bitmap.height);
  const on = room.getContext('2d', { willReadFrequently: true });
  if (!on) {
    throw new Error('This browser cannot read the dots of a picture.');
  }
  on.drawImage(bitmap, 0, 0);
  const { data } = on.getImageData(0, 0, bitmap.width, bitmap.height);
  const dots = new Uint8Array(bitmap.width * bitmap.height);
  for (let at = 0; at < dots.length; at += 1) {
    dots[at] = Math.round((data[at * 4] ?? 0) * 0.3 + (data[at * 4 + 1] ?? 0) * 0.59 + (data[at * 4 + 2] ?? 0) * 0.11);
  }
  return { url: URL.createObjectURL(blob), wide: bitmap.width, high: bitmap.height, gray: { wide: bitmap.width, high: bitmap.height, dots } }; // prettier-ignore
}
export type Pictured = Seen | 'coming' | 'gone';
/** The picture a text names, while it is on its way and once it is there; it is looked for again with another `turn`. */
export function usePicture(host: ToolHost, item: Item, path: string | undefined, turn: number): Pictured {
  const [seen, setSeen] = useState<{ path: string; is: Pictured }>({ path: '', is: 'coming' });
  useEffect(() => {
    if (!path) {
      return undefined;
    }
    let here = true;
    const key = `${item.id} ${path}`;
    const coming = held.get(key) ?? seenOf(host, item, path);
    held.set(key, coming);
    coming.then(
      is => {
        if (here) {
          setSeen({ path, is });
        }
      },
      () => {
        held.delete(key);
        if (here) {
          setSeen({ path, is: 'gone' });
        }
      },
    );
    return () => {
      here = false;
    };
  }, [host, item, path, turn]);
  return seen.path === path ? seen.is : 'coming';
}
export const lookAt = (seen: Seen, box: Box): string | undefined => lookOf(inkIn(seen.gray, box));
export const shapeAt = (seen: Seen, box: Box): ReturnType<typeof traced> => traced(inkIn(seen.gray, box));
/* a photo of a phone has far more dots than it takes to find a sign: it is looked through at a smaller size */
const MOST_DOTS = 2000;
export function signsIn({ gray }: Seen): FoundSigns {
  const by = Math.ceil(Math.max(gray.wide, gray.high) / MOST_DOTS);
  const { rings, signs } = findSigns(smaller(gray, by));
  const back = (box: Box): Box => box.map(one => one * by) as Box;
  return { rings: rings.map(back), signs: signs.map(back) };
}
