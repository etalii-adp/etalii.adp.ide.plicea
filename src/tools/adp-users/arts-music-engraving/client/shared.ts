/* What the designer reads and engraves (etalii.adp spec 120, FR-012, FR-018, FR-019): the score's own text with the files
   it includes, which are files of its level read through the page, made into the model, and each book of it engraved
   on its paper. A score is read again only when one of its texts is another, and a book engraved again only then. */
import { idsOf, type Item, type ToolHost } from '../../../../core/client/common/tool/kit';
import type { Bravura } from '../../library-vexflow/client/public';
import { keptScoreOf } from '../format/edit';
import { readScore } from '../format/read';
import { eventsOf, placeScore } from '../model/place';
import type { Book, Score } from '../model/types';
import { engrave, type Engraved } from './engrave/engrave';

/* a note, chord or rest of the drawing, by where it is written: the file, and where it starts and ends there; a space
   of a file's name is written %20, since a space parts the ids of a selection */
export const SIGN = 'n:';
export const signOf = (from: string): string => SIGN + from.replaceAll('%', '%25').replaceAll(' ', '%20');
export const fromOfSign = (element: string): string | undefined =>
  element.startsWith(SIGN) ? element.slice(SIGN.length).replaceAll('%20', ' ').replaceAll('%25', '%') : undefined;
/* where the notes, chords and rests selected are written */
export const selectedFroms = (picked: string): string[] =>
  idsOf(picked)
    .map(fromOfSign)
    .filter((from): from is string => !!from);

/* a score as the page has it now: the model, and whether a file it includes is still on its way */
export interface ScoreRead {
  readonly score: Score;
  readonly waiting: boolean;
  /* the texts it was read from, by path ('' for its own) */
  readonly texts: ReadonlyMap<string, string>;
}

interface Kept {
  readonly read: ScoreRead;
  readonly books: Map<number, Engraved>;
}
/* the last score read of each item, and what of it was engraved */
const kept = new Map<string, Kept>();

/* the level whose folder holds the score's file: the files it includes are read from there */
export const ownerOf = (item: Item): Item | null => item.parent;

/* reads the score of an item from its text and the files it includes, as the page has them now */
export function scoreOf(host: ToolHost, item: Item, text: string): ScoreRead {
  const owner = ownerOf(item);
  const texts = new Map<string, string>([['', text]]);
  let waiting = false;
  const filesOf = (path: string): string | undefined => {
    if (!owner || !path || path.startsWith('../')) return undefined;
    const file = host.hierarchy.file(owner, path);
    if (!file) {
      waiting = true;
      return undefined;
    }
    if (file.notText) return undefined;
    texts.set(path, file.text);
    return file.text;
  };
  /* read again only where one of its texts is another, or a file it includes was still on its way */
  const held = kept.get(item.id);
  if (held && !held.read.waiting && sameTexts(host, owner, held.read.texts, text)) return held.read;
  /* what an edit made was read by the edit already, where it includes the same files */
  const made = held && !held.read.waiting ? textsNow(host, owner, held.read.texts, text) : undefined;
  const reused = made && keptScoreOf(made, path => !owner || !path || path.startsWith('../'));
  const read: ScoreRead = reused
    ? { score: reused, waiting: false, texts: made }
    : { score: placeScore(readScore(text, filesOf)), waiting, texts };
  kept.set(item.id, { read, books: new Map() });
  return read;
}

/* the texts a score was read from as they are now, where each file is still there and is text */
function textsNow(
  host: ToolHost,
  owner: Item | null,
  texts: ReadonlyMap<string, string>,
  text: string,
): Map<string, string> | undefined {
  const now = new Map<string, string>();
  for (const path of texts.keys()) {
    const file = path === '' ? { text } : owner ? host.hierarchy.file(owner, path) : undefined;
    if (!file || ('notText' in file && file.notText)) return undefined;
    now.set(path, file.text);
  }
  return now;
}

/* whether the texts a score was read from are all as they were */
function sameTexts(host: ToolHost, owner: Item | null, texts: ReadonlyMap<string, string>, text: string): boolean {
  for (const [path, was] of texts) {
    const now = path === '' ? text : owner ? host.hierarchy.file(owner, path)?.text : undefined;
    if (now !== was) return false;
  }
  return true;
}

/* a book of a score engraved, once for as long as the score's texts stay as they are */
export function engravedOf(item: Item, read: ScoreRead, index: number, bravura: Bravura): Engraved | undefined {
  const book: Book | undefined = read.score.books[index];
  if (!book) return undefined;
  const held = kept.get(item.id);
  const books = held?.read === read ? held.books : new Map<number, Engraved>();
  const done = books.get(index);
  if (done) return done;
  const engraved = engrave(book, bravura);
  books.set(index, engraved);
  return engraved;
}

/* what a book is called in the choice of books: the title or piece its headers say, else the name the model gives it
   (its kind and number) with the tempo its music starts in */
export function bookName(book: Book): string {
  const first = book.scores[0];
  const named = book.headers.title || book.headers.piece || first?.headers.piece || first?.headers.title;
  if (named) return named;
  const tempo = first ? eventsOf(first.music).find(event => event.kind === 'tempo' && event.value)?.value : undefined;
  return tempo ? `${book.title}: ${tempo}` : book.title;
}

/* the score of an item as it was last read, where its designer read it */
export const lastScore = (item: Item): Score | undefined => kept.get(item.id)?.read.score;

/* whether a file is a part that scores include, with no \\score of its own: an .ily, or a file of no \\score or
   \\book; opened alone it shows the music of its variables, one staff each (etalii.adp spec 120, T024) */
export const isPart = (item: Item, text: string): boolean =>
  !!item.file?.endsWith('.ily') || !/\\(score|book|bookpart)\b/.test(text);

/* the scores of the item's level that include its file, by their names */
export function includersOf(host: ToolHost, item: Item): string[] {
  const file = item.file;
  if (!file) return [];
  return host.hierarchy
    .everyItem()
    .filter(one => one !== item && one.parent === item.parent && one.kind === item.kind)
    .filter(one => {
      const text = host.hierarchy.doc<{ text: string }>(one)?.text ?? '';
      return [...text.matchAll(/\\include\s+"([^"]+)"/g)].some(
        ([, path]) => path === file || path!.endsWith(`/${file}`),
      );
    })
    .map(one => one.name);
}
