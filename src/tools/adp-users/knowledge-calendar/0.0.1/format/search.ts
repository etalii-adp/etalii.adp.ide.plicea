/* Which entries of a calendar are searched for: every word has to be in the title, the description or a tag of an
   entry, and a word that starts with # is the start of a tag. */
import type { Entry } from './occurrences';

export const matches = (entry: Entry, words: string): boolean => {
  const tags = (entry.tags ?? []).map(tag => tag.toLowerCase());
  const text = [entry.title, entry.text ?? '', ...tags].join('\n').toLowerCase();
  return words
    .toLowerCase()
    .split(/\s+/)
    .filter(word => word && word !== '#')
    .every(word => (word.startsWith('#') ? tags.some(tag => tag.startsWith(word.slice(1))) : text.includes(word)));
};
