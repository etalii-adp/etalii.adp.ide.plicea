/* What the designer reads and engraves (etalii.adp spec 120, FR-012, FR-018, FR-019): the score's own text with the files
   it includes, which are files of its level read through the page, made into the model, and each book of it engraved
   on its paper. A score is read again only when one of its texts is another, and a book engraved again only then. */
import { idsOf, type Item, type ToolHost } from '../../../../../core/client/portal/tool/kit';
import type { Bravura } from '../../../../libraries/library-vexflow/0.0.1/client/public';
import { keptScoreOf } from '../format/reading/settled';
import { readScore } from '../format/reading/read-score';
import { placeScore } from '../format/place-score';
import type { Book, Score, ScoreMusic, StaffGroup } from '../format/types';
import { engrave } from './engrave/engrave-score';
import type { Engraved, EngravedSystem } from './engrave/engrave';
import { nonEmpty, present } from '../../../../../core/platform/present';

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
/* the systems a score of a book was engraved into, with the texts of the files its music is written in then: a score
   whose files are all as they were is not engraved again when another score of its book changed */
interface ScoreKept {
  readonly paper: string;
  readonly texts: ReadonlyMap<string, string>;
  readonly systems: EngravedSystem[];
}
const scoresKept = new Map<string, ScoreKept>();
/* the last score read of each item, and what of it was engraved */
const kept = new Map<string, Kept>();

/* The texts an edit is writing, by the item whose score it edits: the score shows them from the moment the edit was
   made, not only once the storage has answered that they are written. They are let go once it answered, either way. */
const ahead = new Map<string, ReadonlyMap<string, string>>();
const aheadListeners = new Set<() => void>();
/* Shows the texts of an item as they will be once an edit is written, or stops showing them where nothing is given. */
export function showAhead(item: Item, texts: ReadonlyMap<string, string> | undefined): void {
  if (texts) {
    ahead.set(item.id, texts);
  } else if (!ahead.delete(item.id)) {
    return;
  }
  for (const listener of aheadListeners) {
    listener();
  }
}
export const onAhead = (listener: () => void): (() => void) => {
  aheadListeners.add(listener);
  return () => void aheadListeners.delete(listener);
};

/* What an edit of the Properties selects: the music it changed, where it is written now, as the context menu's edits
   select it. The Properties have no selection of their own to change, so the score's pages, which do, are told. */
const repickListeners = new Set<(item: string, froms: readonly string[]) => void>();
/* Has every view of an item pick these places of the music again. */
export function repick(item: Item, froms: readonly string[]): void {
  for (const listener of repickListeners) {
    listener(item.id, froms);
  }
}
export const onRepick = (listener: (item: string, froms: readonly string[]) => void): (() => void) => {
  repickListeners.add(listener);
  return () => void repickListeners.delete(listener);
};

/* the level whose folder holds the score's file: the files it includes are read from there */
export const ownerOf = (item: Item): Item | null => item.parent;

/* reads the score of an item from its text and the files it includes, as the page has them now */
export function scoreOf(host: ToolHost, item: Item, text: string): ScoreRead {
  const owner = ownerOf(item);
  const texts = new Map<string, string>([['', text]]);
  let waiting = false;
  const filesOf = (path: string): string | undefined => {
    if (!owner || !path || path.startsWith('../../')) {
      return undefined;
    }
    const file = host.hierarchy.file(owner, path, true);
    if (!file) {
      waiting = true;
      return undefined;
    }
    if (file.notText) {
      return undefined;
    }
    texts.set(path, file.text);
    return file.text;
  };
  const held = kept.get(item.id);
  /* what an edit is writing, which it read already */
  const writing = ahead.get(item.id);
  if (writing) {
    if (held?.read.texts === writing) {
      return held.read;
    }
    const score = keptScoreOf(writing, path => !owner || !path || path.startsWith('../../'));
    if (score) {
      const read: ScoreRead = { score, waiting: false, texts: writing };
      kept.set(item.id, { read, books: new Map() });
      return read;
    }
  }
  /* read again only where one of its texts is another, or a file it includes was still on its way */
  if (held && !held.read.waiting && sameTexts(host, owner, held.read.texts, text)) {
    return held.read;
  }
  /* what an edit made was read by the edit already, where it includes the same files */
  const made = held && !held.read.waiting ? textsNow(host, owner, held.read.texts, text) : undefined;
  const reused = made && keptScoreOf(made, path => !owner || !path || path.startsWith('../../'));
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
    const file = path === '' ? { text } : owner ? host.hierarchy.file(owner, path, true) : undefined;
    if (!file || ('notText' in file && file.notText)) {
      return undefined;
    }
    now.set(path, file.text);
  }
  return now;
}

/* whether the texts a score was read from are all as they were */
function sameTexts(host: ToolHost, owner: Item | null, texts: ReadonlyMap<string, string>, text: string): boolean {
  for (const [path, was] of texts) {
    const now = path === '' ? text : owner ? host.hierarchy.file(owner, path, true)?.text : undefined;
    if (now !== was) {
      return false;
    }
  }
  return true;
}

/* a book of a score engraved, once for as long as the score's texts stay as they are; of its scores only those whose
   files changed are engraved again */
export function engravedOf(item: Item, read: ScoreRead, index: number, bravura: Bravura): Engraved | undefined {
  const book: Book | undefined = read.score.books[index];
  if (!book) {
    return undefined;
  }
  const held = kept.get(item.id);
  const books = held?.read === read ? held.books : new Map<number, Engraved>();
  const done = books.get(index);
  if (done) {
    return done;
  }
  const paper = JSON.stringify(book.paper);
  const engraved = engrave(book, bravura, (score, at, make) => {
    const key = `${item.id}\u0000${index}\u0000${at}`;
    const files = filesOfScore(score);
    const was = scoresKept.get(key);
    if (
      was?.paper === paper &&
      was.texts.size === files.size &&
      [...files].every(path => was.texts.has(path) && was.texts.get(path) === read.texts.get(path))
    ) {
      return was.systems;
    }
    const systems = make();
    scoresKept.set(key, { paper, texts: new Map([...files].map(path => [path, read.texts.get(path) ?? ''])), systems });
    if (scoresKept.size > 64) {
      scoresKept.delete(present(scoresKept.keys().next().value, 'scoresKept.keys().next().value'));
    }
    return systems;
  });
  books.set(index, engraved);
  return engraved;
}

/* the files a score's music is written in: those of its staves, voices, events and lyrics, and the score's own */
function filesOfScore(score: ScoreMusic): Set<string> {
  const files = new Set<string>(['', score.from.file]);
  const group = (one: StaffGroup): void => {
    files.add(one.from.file);
    for (const child of one.children) {
      if (child.type === 'group') {
        group(child);
        continue;
      }
      files.add(child.from.file);
      for (const voice of child.voices) {
        for (const event of voice.events) {
          files.add(event.from.file);
        }
      }
      for (const lyrics of child.lyrics) {
        for (const syllable of lyrics.syllables) {
          files.add(syllable.from.file);
        }
      }
    }
  };
  group(score.music);
  return files;
}

/* what a book is called in the choice of books: the title or piece its headers say, else the name the model gives it
   (its kind and number) with the tempo its music starts in */
export function bookName(book: Book): string {
  const first = book.scores[0];
  const named =
    nonEmpty(book.headers.title) ??
    nonEmpty(book.headers.piece) ??
    nonEmpty(first?.headers.piece) ??
    first?.headers.title;
  if (named) {
    return named;
  }
  const tempo = first ? tempoOf(first.music) : undefined;
  return tempo ? `${book.title}: ${tempo}` : book.title;
}

/* the first tempo written in a group's music, looked for without listing all of it */
function tempoOf(group: StaffGroup): string | undefined {
  for (const child of group.children) {
    if (child.type === 'group') {
      const found = tempoOf(child);
      if (found) {
        return found;
      }
      continue;
    }
    for (const voice of child.voices) {
      for (const event of voice.events) {
        if (event.kind === 'tempo' && event.value) {
          return event.value;
        }
      }
    }
  }
  return undefined;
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
  if (!file) {
    return [];
  }
  return host.hierarchy
    .everyItem()
    .filter(one => one !== item && one.parent === item.parent && one.kind === item.kind)
    .filter(one => {
      const text = host.hierarchy.doc<{ text: string }>(one)?.text ?? '';
      return [...text.matchAll(/\\include\s+"([^"]+)"/g)].some(
        ([, path]) => path === file || present(path, 'path').endsWith(`/${file}`),
      );
    })
    .map(one => one.name);
}
