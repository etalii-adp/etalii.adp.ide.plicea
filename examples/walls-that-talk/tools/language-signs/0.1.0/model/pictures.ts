/* The pictures a text can be read from: which files are one, what a text of a file is called, and how a picture that was
   added becomes a text. */
import type { ToolDocument } from '../document';
import { addText, setText } from './edits';

export const PICTURE_ENDINGS = ['.png', '.jpg', '.jpeg', '.webp', '.gif'] as const;
export const NEW_PICTURE = 'New picture';
export const isPicture = (name: string): boolean => PICTURE_ENDINGS.some(ending => name.toLowerCase().endsWith(ending));
/** What a text is called after its file: "pictures/temple_wall-2.jpg" is "Temple wall 2". */
export function nameOf(path: string): string {
  const file = path.split('/').pop() ?? path;
  const plain = file.replace(/\.[^.]+$/, '').replace(/[\s_-]+/g, ' ').trim(); // prettier-ignore
  return plain ? plain[0]?.toUpperCase() + plain.slice(1) : NEW_PICTURE;
}
/** Shows a picture in a text that waits for one, or else in a text of its own; answers the id of that text. */
export function readFrom(
  doc: ToolDocument,
  picture: string,
  size: [number, number] | undefined,
  waits?: string,
): string {
  const own = doc.texts.find(one => one.id === waits && !one.pieces);
  if (own) {
    setText(doc, own.id, { picture, size, ...(own.name === NEW_PICTURE ? { name: nameOf(picture) } : {}) });
    return own.id;
  }
  return addText(doc, { name: nameOf(picture), picture, ...(size ? { size } : {}), runs: doc.runs, marks: [] }).id;
}
