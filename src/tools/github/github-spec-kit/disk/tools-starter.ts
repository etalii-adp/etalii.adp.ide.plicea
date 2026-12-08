/* What a new Spec Kit item starts with (etalii.adp spec 112, contracts/spec-kit-reading.md, section 1): a line that
   says what the file is, and the folder of the Spec Kit project, which is the folder the file is in. */
export const starter = (_name: string): string =>
  "# A Spec Kit project, shown by Plicea's GitHub Spec Kit designer: root is the folder that holds .specify/ and specs/.\nroot: .\n";
