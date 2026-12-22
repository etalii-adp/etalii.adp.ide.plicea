/* What a picture that is a file of the project is, as a document shows it (etalii.adp spec 107, research R8): every
   backend answers content.ReadPicture by these rules, so a document shows the same pictures wherever it is open. */
import { Refused } from './backend';

/* the largest picture that is read */
export const PICTURE_MOST = 5 * 1024 * 1024;

/* What a file is as a picture, by its first bytes, and none where it begins as no PNG, JPEG, GIF or WebP does: the
   name of a file says nothing, so an SVG (which can hold script) or anything else named .png is no picture. */
export function pictureType(bytes: Uint8Array): string | undefined {
  const starts = (...first: number[]): boolean => first.every((byte, at) => bytes[at] === byte);
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) {
    return 'image/png';
  }
  if (starts(0xff, 0xd8, 0xff)) {
    return 'image/jpeg';
  }
  if (starts(0x47, 0x49, 0x46, 0x38)) {
    return 'image/gif';
  }
  if (
    starts(0x52, 0x49, 0x46, 0x46) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return undefined;
}

/* The path of a picture from the project's root folder: folder is the folder of the document that shows it, from the
   root, and address what the document names. Refused for an address that is not a path in the project: one with a
   scheme or a host, one from the root of the computer, and one that leaves the root folder. */
export function picturePath(folder: string, address: string): string {
  const named = address.split(/[?#]/)[0];
  if (!named || /^[a-z][a-z0-9+.-]*:/i.test(named) || named.startsWith('/') || named.startsWith('\\')) {
    throw new Refused('outside', `${address} is no picture of the project.`);
  }
  return pathFrom(folder, decodeURIComponent(named), address, 'picture');
}

/* The path from the project's root folder of a file a document names by its path from the folder it is in, as the PDF
   file a PDF document shows: its name as it is on disk, which nothing is decoded in. Refused as a picture's is. */
export function besidePath(folder: string, address: string): string {
  if (!address || /^[a-z][a-z0-9+.-]*:/i.test(address) || address.startsWith('/') || address.startsWith('\\')) {
    throw new Refused('outside', `${address || 'An empty path'} is no file of the project.`);
  }
  return pathFrom(folder, address, address, 'file');
}

/* The path of a file from the folder a document is in, by its path from the project's root folder: with / between its
   parts, and .. for each folder it goes up, which besidePath reads again. */
export function besideAddress(folder: string, path: string): string {
  const from = folder ? folder.split('/').filter(Boolean) : [];
  const to = path.split('/');
  let same = 0;
  while (same < from.length && same < to.length - 1 && from[same] === to[same]) {
    same++;
  }
  return [...from.slice(same).map(() => '..'), ...to.slice(same)].join('/');
}

function pathFrom(folder: string, named: string, address: string, what: string): string {
  const parts: string[] = folder ? folder.split('/').filter(Boolean) : [];
  for (const part of named.split(/[/\\]/)) {
    if (part === '' || part === '.') {
      continue;
    }
    if (part === '..') {
      if (!parts.length) {
        throw new Refused('outside', `${address} leads out of the project's root folder.`);
      }
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  if (!parts.length) {
    throw new Refused('outside', `${address} is no ${what} of the project.`);
  }
  return parts.join('/');
}

/* the bytes as a picture, or refused where they are none or too large */
export function pictureOf(path: string, bytes: Uint8Array): { bytes: Uint8Array; type: string } {
  if (bytes.length > PICTURE_MOST) {
    throw new Refused('invalid', `${path} is larger than 5 MB, and is not shown.`);
  }
  const type = pictureType(bytes);
  if (!type) {
    throw new Refused('invalid', `${path} is no PNG, JPEG, GIF or WebP picture, and is not shown.`);
  }
  return { bytes, type };
}
