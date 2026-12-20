/* What a new score starts with (etalii.adp spec 120, FR-005): a title, one staff in the treble clef and 4/4, and one
   empty bar, which LilyPond 2.26 engraves as it is. */
export const newExampleFile = (): string =>
  [
    '\\version "2.26.0"',
    '',
    '\\header {',
    '  title = "Untitled"',
    '}',
    '',
    '\\score {',
    '  \\new Staff {',
    '    \\clef treble',
    '    \\time 4/4',
    '    s1',
    '  }',
    '  \\layout { }',
    '}',
    '',
  ].join('\n');

/* what a new one starts with where the agent adds it: one empty bar either way */
export const newEmptyFile = newExampleFile;
