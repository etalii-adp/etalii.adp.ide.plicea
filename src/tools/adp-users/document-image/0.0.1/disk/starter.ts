/* What a new image starts with: a white sheet of 1280 by 800 pixels, as a PNG file, to draw on or to put a picture in the
   place of. Its bytes are here as base64, as the document of a binary kind is handed over. */
const SHEET =
  'iVBORw0KGgoAAAANSUhEUgAABQAAAAMgAQAAAABU4/JWAAACDElEQVR42u3OIQEAAAACIP+f1hsGWEB6LoKCgoKCgoKCgoKCgoKC' +
  'goKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKC' +
  'goKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKC' +
  'goKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKC' +
  'goKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKC' +
  'goKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKC' +
  'goKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKC' +
  'goKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgr8GmjUpL/fjIU0AAAAASUVORK5CYII=';

export const newExampleFile = (): string => SHEET;

/* What a new one starts with where the agent adds it: the same, which it draws on. */
export const newEmptyFile = newExampleFile;
