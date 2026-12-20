/* What a new website bookmark starts with: an Internet Shortcut that names no website yet, so that it shows where its
   address is entered until one is. */
export const newExampleFile = (_name: string): string => '[InternetShortcut]\nURL=\n';

/* what a new one starts with where the agent adds it: no website either way */
export const newEmptyFile = newExampleFile;
