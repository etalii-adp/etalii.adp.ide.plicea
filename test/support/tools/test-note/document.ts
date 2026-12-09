/* The document of a test note: its notes, each with an id and its text, which a collaboration shares as they are. */
export interface TestNote {
  readonly id: string;
  readonly text: string;
}
export interface TestNoteDocument {
  objects: TestNote[];
}
