/* What a new Spec Kit item starts with (etalii.adp spec 112, contracts/spec-kit-reading.md, section 1): a line that
   says what the file is, and the folder of the Spec Kit project, which is the folder the file is in. */
export const newExampleFile = (_name: string): string =>
  "# A Spec Kit project, shown by Plicea's GitHub Spec Kit designer: root is the folder that holds .specify/ and specs/.\nroot: .\n";

/* what a new one starts with where the agent adds it: the same file either way: it holds no items of its own */
export const newEmptyFile = newExampleFile;
