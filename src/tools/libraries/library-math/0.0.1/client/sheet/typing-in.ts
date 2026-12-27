/* What the Toolbox does to a sheet while a formula of it is typed in: an entry goes to its caret. Each open sheet says so
   here, by its item, while it is drawn; it answers whether it took the entry. */

/** What takes an entry of the Toolbox, by the item of each open sheet. */
export const typingIn = new Map<string, (entry: string) => boolean>();
