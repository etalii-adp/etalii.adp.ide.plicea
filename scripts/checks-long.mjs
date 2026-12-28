/* A file of the source holds one logical part, and stays under 400 lines (ADP-STRUCTURE-005 and ADP-MODULE-008 of the
   architecture and coding principles; Peter, 2026-12-26).
   Every file is split that far since 28 December 2026, so there are no exceptions. */

/* The most lines a file may have. */
export const MOST_LINES = 400;

/* The files of src/ that are too long. */
export function longIn(texts) {
  return Object.entries(texts).flatMap(([file, text]) => {
    if (!/^src\/.*\.tsx?$/.test(file) || /\/(?:gen|tests)\/|(?:\.d\.ts$)/.test(file)) {
      return [];
    }
    const lines = text.trimEnd().split('\n').length;
    return lines > MOST_LINES
      ? [
          `${file}: it has ${lines} lines, more than ${MOST_LINES}; split it, one logical part per file (ADP-STRUCTURE-005)`,
        ]
      : [];
  });
}
