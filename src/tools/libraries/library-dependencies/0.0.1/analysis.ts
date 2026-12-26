/* How a program is composed, as the reader of a language read it from the source: the types with what each takes, what is
   registered to answer for a service, where the program begins, and the switches it chooses with. Nothing of it is
   guessed: a lifetime the code does not say is unknown, and a condition is a switch only where the code compares one
   thing with values it names (Peter, 2026-12-24). It is kept as it is in the file of the diagram (kept.ts). */

/* how long what is made for a service lives */
export const LIVES = ['singleton', 'scoped', 'transient', 'unknown'] as const;
export type Life = (typeof LIVES)[number];

/* the values of switches something holds under: all of the switches, and of each any of the values; or any of several
   ways, where it is one switch or another */
export interface Chosen {
  readonly switch: string;
  readonly values: readonly string[];
}
export interface AnyOf {
  readonly any: ReadonlyArray<readonly Condition[]>;
}
export type Condition = Chosen | AnyOf;
type When = readonly Condition[];

/* one thing a type takes, and how it gets in */
export const WAYS_IN = ['constructor', 'property', 'field', 'asked', 'made'] as const;
export type WayIn = (typeof WAYS_IN)[number];
export interface Take {
  readonly name: string;
  readonly type: string;
  /* the generic type it is one of, as ILogger<> of ILogger<Store> */
  readonly open?: string;
  readonly by?: WayIn;
  readonly key?: string;
  /* it takes all that is registered for the type */
  readonly many?: boolean;
  readonly optional?: boolean;
  /* a number, a text or the like, which nothing is registered for */
  readonly value?: boolean;
  /* the framework answers for it */
  readonly given?: boolean;
  readonly line?: number;
  readonly when?: When;
}
export interface TypeRead {
  readonly name: string;
  readonly label: string;
  /* interface, class, abstract, record, struct, function, program or unknown */
  readonly form: string;
  readonly file?: string;
  readonly line?: number;
  readonly takes?: readonly Take[];
}

/* what a factory hands a parameter: what answers for a service, or a type itself */
export interface Given {
  readonly service?: string;
  readonly key?: string;
  readonly type?: string;
  /* several types, as a list of rules made by hand */
  readonly all?: readonly string[];
  /* one of these, each under values of the switches */
  readonly ways?: ReadonlyArray<Given & { readonly when?: When }>;
}
export interface Registration {
  readonly service: string;
  readonly key?: string;
  readonly type?: string;
  readonly life: Life;
  /* type, factory, instance, made (by hand), framework, or removed */
  readonly how: string;
  /* what answers for this other service answers for it too */
  readonly same?: string;
  /* it counts only where nothing was registered before it */
  readonly try?: boolean;
  /* it takes the place of what was registered before it */
  readonly replaces?: boolean;
  /* when it is registered cannot be read from the code */
  readonly unsure?: boolean;
  readonly gives?: Readonly<Record<string, Given>>;
  readonly when?: When;
  readonly file?: string;
  readonly line?: number;
  readonly code?: string;
}
export interface Root {
  readonly type: string;
  readonly note?: string;
  readonly when?: When;
}
export interface Switch {
  readonly id: string;
  readonly label: string;
  /* the expression of the source that is compared */
  readonly code?: string;
  readonly values: ReadonlyArray<{ readonly id: string; readonly label: string }>;
  readonly file?: string;
  readonly line?: number;
}
/* something that could not be read, or not whole */
export interface Note {
  readonly message: string;
  readonly file?: string;
  readonly line?: number;
  /* it registers things that are in no source here, so what is missing may be there */
  readonly outside?: boolean;
}
export interface Analysis {
  readonly types: readonly TypeRead[];
  readonly registrations: readonly Registration[];
  readonly roots: readonly Root[];
  readonly switches: readonly Switch[];
  readonly notes: readonly Note[];
  /* how many files were read */
  readonly files?: number;
}

/** A type without the namespaces, modules and packages of it and of what is between its brackets: List<Meter> of
    System.List<Atlas.Meter>. */
export const bare = (type: string): string =>
  type
    .split(/([^\w$.:/]+)/)
    .map(part => part.slice(Math.max(part.lastIndexOf('.'), part.lastIndexOf(':'), part.lastIndexOf('/')) + 1) || part)
    .join('');

export const NOTHING_READ: Analysis = { types: [], registrations: [], roots: [], switches: [], notes: [] };
