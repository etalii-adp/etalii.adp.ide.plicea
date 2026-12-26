/* Takes a member out of an object that is a plain table of the file or the message it came from, where a Map would have
   to be turned into one at every read and write. It is the one place that deletes by a computed name (ADP-COLLECTION-004
   of etalii.adp's TypeScript guiding principles): a table nobody writes to a file is a Map, and is not dropped from. */
export function drop<T extends object>(from: T, key: keyof T): void {
  Reflect.deleteProperty(from, key);
}
