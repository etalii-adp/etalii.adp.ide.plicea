/* The books and staves of a score as Link and search list them (src/core/platform/service/items.ts; etalii.adp spec 120,
   FR-050): LilyPond gives them no ids, so each is known by its place, b.1 for the first book and b.1.s.2 for its second
   staff, and named by its title or its instrument. A staff renamed elsewhere takes the new name as its instrument where
   its file writes that name as words. Nothing here reads a disk. */
import {
  placedKey,
  placeOfKey,
  type ItemsForm,
  type LinkableItem,
} from '../../../../../../core/platform/service/items';
import { scoreOfTexts } from '../../format/reading/settled';
import { readLily } from '../../format/reading/syntax';
import type { Score, Staff, StaffGroup } from '../../format/types';
import { present, nonEmpty } from '../../../../../../core/platform/present';

const stavesOf = (group: StaffGroup): Staff[] =>
  group.children.flatMap(child => (child.type === 'group' ? stavesOf(child) : [child]));

/* the score of a file, or none where it is no whole text of LilyPond */
const scoreOf = (text: string): Score | undefined =>
  readLily(text).fault ? undefined : scoreOfTexts(new Map([['', text]]));

export const items: ItemsForm<string> = {
  read: text => text,
  write: text => text,
  items(text) {
    const score = scoreOf(text);
    if (!score) {
      return [];
    }
    const found: LinkableItem[] = [];
    score.books.forEach((book, at) => {
      const title = nonEmpty(book.headers.title) ?? nonEmpty(book.title) ?? `Book ${at + 1}`;
      found.push({ key: placedKey(`b.${at + 1}`), name: title, path: [], what: 'Book' });
      const staves = book.scores.flatMap(music => stavesOf(music.music));
      staves.forEach((staff, number) =>
        found.push({
          key: placedKey(`b.${at + 1}.s.${number + 1}`),
          name: nonEmpty(staff.instrument) ?? `Staff ${number + 1}`,
          path: [title],
          what: 'Staff',
        }),
      );
    });
    return found;
  },
  update(text, update) {
    const place = /^b\.(\d+)\.s\.(\d+)$/.exec(placeOfKey(update.key) ?? '');
    const score = place && update.name ? scoreOf(text) : undefined;
    const book = score?.books[Number(present(place, 'place')[1]) - 1];
    const staff = book?.scores.flatMap(music => stavesOf(music.music))[Number(present(place, 'place')[2]) - 1];
    if (staff?.from.file !== '') {
      return undefined;
    }
    /* its name in the \with block of its \new, or set in its music */
    const withBlock =
      /^\\new\s+\w+(?:\s*=\s*"[^"]*")?\s*\\with\s*\{[^}]*?instrumentName\s*=\s*"((?:[^"\\]|\\.)*)"/.exec(
        text.slice(staff.from.start),
      );
    const set = /instrumentName\s*=\s*"((?:[^"\\]|\\.)*)"/.exec(text.slice(staff.from.start, staff.from.end));
    const name = withBlock ?? set;
    if (!name) {
      return undefined;
    }
    const at = staff.from.start + name.index + name[0].length - present(name[1], 'name[1]').length - 1;
    const words = present(update.name, 'update.name').replaceAll('\\', '\\\\').replaceAll('"', '\\"');
    return text.slice(0, at) + words + text.slice(at + present(name[1], 'name[1]').length);
  },
  /* LilyPond keeps no ids */
  accepts: () => false,
};
