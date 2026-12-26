/* A language the code editor highlights a text as, as the tool of its files says it in the language.ts of its
   folder. */
export interface Language {
  /* what the names of the files written in it end with */
  endings: readonly string[];
  /* its keywords, with a bar between them, and whether they are written in capitals as well */
  words: string;
  anyCase?: boolean;
  /* the comment a line ends with: what is before it, and the comment */
  comment: RegExp;
  /* whether the keys of settings are marked in it, as they are in a text of no language */
  keys?: boolean;
  /* whether it is prose, in which a quote or a number is no more than a word: nothing of a line is marked but its comment */
  prose?: boolean;
  /* how a text of it falls apart into its elements, where its tool says it: it is then marked by this alone, each
     element for its own color (ToolLook), and by nothing of what is said above */
  grammar?: TextGrammar;
}

/* What a text of a language is made of, as its tool says it: from the start of the text on, the first rule of the state
   it is in that matches soonest says what a piece of it is, and may lead to another state, as a quote into a text and
   the next one out of it. An element is a word of the tool's own. */
export type TextGrammar = Readonly<Record<string, TextState>> & { readonly start: TextState };
export interface TextState {
  /* the element of what no rule of the state matches; without it that is of none */
  readonly rest?: string;
  readonly rules: readonly TextRule[];
}
export interface TextRule {
  /* what it matches, with no reference back to a group of it; ^ and $ are the ends of a line */
  readonly match: RegExp;
  /* the element of what it matches, or of each group of it in turn: the groups are then all there is of the match. ''
     is no element */
  readonly as?: string | readonly string[];
  /* the elements of the words among what it matches, before the one it has as any other: by an element, its words with a
     bar between them */
  readonly words?: Readonly<Record<string, string>>;
  /* the state that follows it, over this one, or whether the one below this one is back */
  readonly to?: string;
  readonly back?: true;
}

/** The class a piece of a text has for its element, which the style of its language (ToolLook) colors it by. */
export const elementClass = (element: string): string => `x-${element.replace(/\W/g, '_')}`;
/** The class a text has for the tool whose colors it has, by what that tool is called (ToolNamed). */
export const lookClass = (name: string): string => `look-${name}`;

/* How a language tool shows a text: what the text is made of, and the style sheet of its elements (elementClass) within a
   text of it (lookClass), made of what the tool's own settings hold, by their keys. */
export interface ToolLook {
  readonly grammar: TextGrammar;
  readonly style: (held: (key: string) => string | boolean | undefined) => string;
}
