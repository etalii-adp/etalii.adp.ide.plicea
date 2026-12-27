/* Reads a LilyPond file, with the files it includes, into the document the designer shows. */
import type { FilesOf, Read } from './read';
import { Reader } from './reader';

/* The score whose own file is the text given, with the files it includes read through filesOf. */
export function readScore(text: string, filesOf: FilesOf, path = ''): Read {
  const reader = new Reader(filesOf);
  reader.file(path, text);
  if (!reader.read.books.length) {
    reader.parts(path);
  }
  return reader.read;
}
