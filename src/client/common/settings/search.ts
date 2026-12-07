/* What the field of the Settings dialog finds: a setting is found where every word that is typed is part of one of
   the words it goes by, its name, the page it is on, or what a field of a page of its own is called. */
export const wordsOf = (sought: string): string[] => sought.toLowerCase().split(/\s+/).filter(Boolean);

export const found = (sought: string, words: readonly string[]): boolean => {
  const typed = wordsOf(sought);
  const known = words.map(word => word.toLowerCase());
  return typed.length > 0 && typed.every(part => known.some(word => word.includes(part)));
};
