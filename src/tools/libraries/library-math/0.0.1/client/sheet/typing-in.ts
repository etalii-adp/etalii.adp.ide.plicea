/* What the Toolbox does to a sheet while a formula of it is typed in: an entry goes to its caret. Each open sheet says so
   here, by its item, while it is drawn; it answers whether it took the entry. */

/** What takes an entry of the Toolbox, by the item of each open sheet. */
const typingIn = new Map<string, (entry: string) => boolean>();
/* what takes an entry in the sheet of an item */
export const typedInto = (key: string): ((entry: string) => boolean) | undefined => typingIn.get(key);
/* says what takes an entry in the sheet of an item */
export const typesInto = (key: string, value: (entry: string) => boolean): void => void typingIn.set(key, value);
/* the sheet of an item is gone */
export const typesNoMore = (key: string): boolean => typingIn.delete(key);
