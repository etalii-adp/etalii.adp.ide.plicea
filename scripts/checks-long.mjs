/* A file of the source holds one logical part, and stays under 400 lines (ADP-STRUCTURE-005 and ADP-MODULE-008 of the
   architecture and coding principles; Peter, 2026-12-26). The files that were longer when the check came are listed in
   checks.long.json, each with the most lines it may have: such a file is split, or stays as long as it is, and one
   that is no longer than 400 lines is taken off the list, so that the list only shrinks. */

/* The most lines a file may have, unless it is listed. */
export const MOST_LINES = 400;

/* The files of src/ that are too long, and the entries of the list that hold for nothing any more. */
export function longIn(texts, listed) {
  const found = [];
  for (const [file, text] of Object.entries(texts)) {
    if (!/^src\/.*\.tsx?$/.test(file) || /\/(?:gen|tests)\/|(?:\.d\.ts$)/.test(file)) {
      continue;
    }
    const lines = text.trimEnd().split('\n').length;
    const most = listed[file];
    if (most === undefined && lines > MOST_LINES) {
      found.push(
        `${file}: it has ${lines} lines, more than ${MOST_LINES}; split it, one logical part per file (ADP-STRUCTURE-005)`,
      );
    } else if (most !== undefined && lines > most) {
      found.push(
        `${file}: it has ${lines} lines, and checks.long.json lets it have ${most}; put what is new in a file of its own (ADP-STRUCTURE-005)`,
      );
    } else if (most !== undefined && lines <= MOST_LINES) {
      found.push(`checks.long.json: ${file} has no more than ${MOST_LINES} lines; take it off the list`);
    }
  }
  for (const file of Object.keys(listed)) {
    if (!(file in texts)) {
      found.push(`checks.long.json: ${file} is not there; take it off the list`);
    }
  }
  return found;
}
