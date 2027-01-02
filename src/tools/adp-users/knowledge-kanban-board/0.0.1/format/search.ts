/* What is searched for on a Kanban board. Every word has to be in the title, the description, a tag or the assignee of
   an item; a word that starts with # is the start of a tag, and one that starts with @ of a name of its assignee. */
import type { Board, Item } from './board';

const wordsOf = (words: string): readonly string[] => words.toLowerCase().split(/\s+/).filter(Boolean);

/** Whether an item has everything that is searched for; an empty search finds every item. */
export function matches(item: Item, words: string): boolean {
  const tags = (item.tags ?? []).map(tag => tag.toLowerCase());
  const assignee = (item.assignee ?? '').toLowerCase();
  const text = [item.title, item.text ?? '', assignee, ...tags].join('\n').toLowerCase();
  return wordsOf(words)
    .filter(word => word !== '#' && word !== '@')
    .every(word =>
      word.startsWith('#')
        ? tags.some(tag => tag.startsWith(word.slice(1)))
        : word.startsWith('@')
          ? assignee.split(' ').some(name => name.startsWith(word.slice(1)))
          : text.includes(word),
    );
}

/** A tag of the board, or a person its items are assigned to, and how many items have it. */
export interface Mark {
  /* what is typed to find it: "#design", "@Mira Hassan" */
  readonly word: string;
  readonly count: number;
}
function counted(sign: string, all: readonly string[]): Mark[] {
  const marks = new Map<string, { word: string; count: number }>();
  for (const said of all) {
    const mark = marks.get(said.toLowerCase()) ?? { word: `${sign}${said}`, count: 0 };
    mark.count++;
    marks.set(said.toLowerCase(), mark);
  }
  return [...marks.values()].sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));
}
/** The tags and the people of a board, the ones on most items first. */
export const marksOf = ({ items }: Board): readonly Mark[] => [
  ...counted(
    '#',
    items.flatMap(item => item.tags ?? []),
  ),
  ...counted(
    '@',
    items.flatMap(item => item.assignee ?? []),
  ),
];

/* what is being typed at the end of the search, and what stands before it */
function lastOf(words: string): { readonly before: string; readonly last: string } {
  const at = Math.max(words.lastIndexOf('#'), words.lastIndexOf('@'), words.lastIndexOf(' ') + 1);
  return { before: words.slice(0, at), last: words.slice(at) };
}
/** Whether a mark is searched for already. */
export const isSought = (words: string, { word }: Mark): boolean =>
  ` ${words.toLowerCase()} `.includes(` ${word.toLowerCase()} `);
/** The marks that go on with what is typed: all of them where nothing is, by any part of them otherwise. */
export function suggested(marks: readonly Mark[], words: string): readonly Mark[] {
  const last = lastOf(words).last.toLowerCase();
  return marks.filter(mark => !isSought(words, mark) && mark.word.toLowerCase().includes(last));
}
/** The search once a mark is chosen in the place of what was being typed. */
export const withMark = (words: string, { word }: Mark): string => {
  const { before, last } = lastOf(words);
  const kept = last && word.toLowerCase().includes(last.toLowerCase()) ? before : words;
  return `${kept.trimEnd()} ${word} `.trimStart();
};
/** The search with a mark, or without it where it was searched for already. */
export const toggledMark = (words: string, mark: Mark): string =>
  isSought(words, mark)
    ? ` ${words} `.replace(new RegExp(` ${escaped(mark.word)} `, 'i'), ' ').trim()
    : `${words.trimEnd()} ${mark.word} `.trimStart();
const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
