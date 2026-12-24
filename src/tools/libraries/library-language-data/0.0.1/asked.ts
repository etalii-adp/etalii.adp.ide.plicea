/* What the worker of the data languages is asked and answers (worker/worker.ts): plain data, copied from the service's
   thread to the worker's. A language tool that uses it says, for a file, the form of its text and the schema it is held
   to; the positions and what is answered are those of the Language Server Protocol, lines and characters from 0, so
   that the IDE's part for languages reads them as it reads any language service's. */

/** The form of a text. */
export type DataForm = 'json' | 'yaml';

/** The schema a text is held to: the `$id` of the schema, and every schema that one refers to, itself included. A
    reference to another schema is followed from the `$id` of the schema that makes it. */
export interface DataSchemas {
  readonly schema: string;
  readonly all: readonly object[];
}

/** What a language tool says of a file for the worker. */
export interface DataOf {
  readonly as: DataForm;
  /* none where the file is held to no schema: only its form is checked then */
  readonly schemas?: DataSchemas;
  /* what the text itself calls its schema, where it names one (the `$schema` of a JSON text): that name leads to the
     schema it is held to, or to none, so that nothing else is looked for under it */
  readonly names?: string;
  /* why the text is checked for its form only although it names a schema, in a sentence: said as a remark where the
     schema is named */
  readonly unheld?: string;
  /** whether a JSON text may hold comments and commas at the end of a list, as the files of TypeScript's settings do */
  readonly lenient?: true;
}

export interface DataPosition {
  readonly line: number;
  readonly character: number;
}
export interface DataRange {
  readonly start: DataPosition;
  readonly end: DataPosition;
}

/** What the worker is asked: what is wrong in a text, what a place may hold, or what is at a place. */
export type DataAsked =
  | ({ readonly do: 'check'; readonly text: string } & DataOf)
  | ({ readonly do: 'complete'; readonly text: string; readonly position: DataPosition } & DataOf)
  | ({ readonly do: 'describe'; readonly text: string; readonly position: DataPosition } & DataOf);

/** What is wrong at a place, as a diagnostic of the protocol: severity 1 an error, 2 a warning, 3 a remark. */
export interface DataFinding {
  readonly range: DataRange;
  readonly severity: 1 | 2 | 3;
  readonly message: string;
  readonly code?: string;
}

/** What a place may hold, as an item of the protocol's completion: the text that takes the place of the range. */
export interface DataOffered {
  readonly label: string;
  readonly detail?: string;
  readonly documentation?: string;
  /* 10 a key, 12 a value */
  readonly kind: 10 | 12;
  readonly textEdit: { readonly range: DataRange; readonly newText: string };
}

/** What is at a place, as the protocol's hover. */
export interface DataDescribed {
  readonly contents: { readonly kind: 'markdown'; readonly value: string };
  readonly range: DataRange;
}

/** The most that is answered of one text. */
export const MOST_FINDINGS = 200;
export const MOST_OFFERED = 100;
