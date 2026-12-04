/* The file the program writes beside one it replaces (write.ts): how it is named, and whether a name is such a file's.
   It is there until it is renamed over what was there, and is no file of a project: the watcher hands on no hint of
   it (watch.ts). */

/* the name of the file beside one of a name: count tells the files one program writes apart */
export const besideOf = (name: string, count: number): string => `.~${name}.${process.pid}-${count}.tmp`;
/* true for a name the program gives such a file, whichever program wrote it */
export const isBeside = (name: string): boolean => /^\.~.+\.\d+-\d+\.tmp$/.test(name);
