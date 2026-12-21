/* The marks an edit writes on a note, chord or rest (etalii.adp spec 120, FR-030, FR-031): what is written, what it is
   called, and the group of the Toolbox and the Properties it is in. */
export type MarkGroup = 'Articulations' | 'Ornaments' | 'Dynamics' | 'Hairpins' | 'Ties and slurs';
export const MARKS: ReadonlyArray<readonly [written: string, label: string, group: MarkGroup]> = [
  ['-.', 'Staccato', 'Articulations'],
  ['-!', 'Staccatissimo', 'Articulations'],
  ['->', 'Accent', 'Articulations'],
  ['--', 'Tenuto', 'Articulations'],
  ['-^', 'Marcato', 'Articulations'],
  ['-_', 'Portato', 'Articulations'],
  ['\\fermata', 'Fermata', 'Ornaments'],
  ['\\trill', 'Trill', 'Ornaments'],
  ['\\turn', 'Turn', 'Ornaments'],
  ['\\mordent', 'Mordent', 'Ornaments'],
  ['\\prall', 'Prall', 'Ornaments'],
  ['\\ppp', 'ppp', 'Dynamics'],
  ['\\pp', 'pp', 'Dynamics'],
  ['\\p', 'p', 'Dynamics'],
  ['\\mp', 'mp', 'Dynamics'],
  ['\\mf', 'mf', 'Dynamics'],
  ['\\f', 'f', 'Dynamics'],
  ['\\ff', 'ff', 'Dynamics'],
  ['\\fff', 'fff', 'Dynamics'],
  ['\\sf', 'sf', 'Dynamics'],
  ['\\sfz', 'sfz', 'Dynamics'],
  ['\\fp', 'fp', 'Dynamics'],
  ['\\<', 'Crescendo', 'Hairpins'],
  ['\\>', 'Decrescendo', 'Hairpins'],
  ['\\!', 'End of hairpin', 'Hairpins'],
  ['~', 'Tie', 'Ties and slurs'],
];
export const markLabel = (written: string): string => MARKS.find(([one]) => one === written)?.[1] ?? written;
