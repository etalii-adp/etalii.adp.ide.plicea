/* A program as the reader of a language hands it to be followed (follow.ts): its modules with their types, their functions
   and what they do, in one small form for every language that has no compiler of its own to ask. The reader of a language
   makes it of the source, and says nothing it did not find there. */

/* a type as the source names it where something is taken */
export interface TypeSaid {
  /* as it is written, for a type that is not in the source */
  readonly text: string;
  /* the name to look up, without what is around it: Store of readonly Store[], of Optional[Store] and of Arc<dyn Store> */
  readonly name?: string;
  readonly many?: boolean;
  readonly optional?: boolean;
  /* a number, a text, a function or the like, which nothing answers for */
  readonly value?: boolean;
}

interface Said {
  /* the source of it, on one line */
  readonly code?: string;
  readonly line?: number;
}
export interface Arg {
  readonly name?: string;
  readonly value: Expr;
  /* it hands on all there is in it */
  readonly spread?: boolean;
}
/* one way of a choice: under values of what is chosen on, or where something is so; with neither, in every other case */
export interface Arm {
  readonly values?: readonly Expr[];
  readonly when?: Expr;
  readonly gives: Expr;
}
export type Expr = Said &
  (
    | { readonly is: 'text'; readonly value: string }
    /* a number, true, false or null */
    | { readonly is: 'known'; readonly value: string }
    | { readonly is: 'name'; readonly name: string }
    /* the object a method is of */
    | { readonly is: 'self' }
    | { readonly is: 'member'; readonly of: Expr; readonly name: string }
    | { readonly is: 'item'; readonly of: Expr; readonly at: Expr }
    | { readonly is: 'call'; readonly of: Expr; readonly args: readonly Arg[] }
    | { readonly is: 'list'; readonly items: readonly Expr[] }
    /* a literal of an object, of a type where it names one, as a struct of Rust */
    | { readonly is: 'object'; readonly entries: readonly Arg[]; readonly type?: string }
    | { readonly is: 'same'; readonly left: Expr; readonly right: Expr }
    /* whether the left is one of the right */
    | { readonly is: 'among'; readonly left: Expr; readonly right: Expr }
    | { readonly is: 'not'; readonly of: Expr }
    | { readonly is: 'and' | 'or'; readonly left: Expr; readonly right: Expr }
    | { readonly is: 'choose'; readonly on?: Expr; readonly arms: readonly Arm[] }
    | { readonly is: 'function'; readonly of: Fn }
    /* steps, and what the last of them gives */
    | { readonly is: 'block'; readonly body: readonly Step[] }
    /* anything else, with what is in it */
    | { readonly is: 'other'; readonly parts: readonly Expr[] }
  );

export type Step = { readonly line?: number } & (
  | { readonly is: 'let'; readonly name: string; readonly type?: TypeSaid; readonly to?: Expr }
  /* the parts of an object or a list, each under its name: { store } of what a function answers */
  | { readonly is: 'parts'; readonly names: readonly Part[]; readonly to: Expr }
  | { readonly is: 'set'; readonly target: Expr; readonly to: Expr }
  | { readonly is: 'do'; readonly of: Expr }
  /* what a block gives */
  | { readonly is: 'give'; readonly of: Expr }
  | { readonly is: 'return'; readonly of?: Expr }
  /* it goes no further: an error that is thrown, or the end of the program */
  | { readonly is: 'fail'; readonly of?: Expr }
  /* it goes on after the loop, or with the next of it */
  | { readonly is: 'leave' }
  | { readonly is: 'loop'; readonly names: readonly string[]; readonly over?: Expr; readonly body: readonly Step[] }
  | {
      readonly is: 'try';
      readonly body: readonly Step[];
      readonly else: readonly Step[];
      readonly after: readonly Step[];
    }
);
/* a part of an object by its key, or of a list by its place */
export interface Part {
  readonly name: string;
  readonly key: string | number;
}

export interface Param {
  readonly name: string;
  readonly type?: TypeSaid;
  readonly first?: Expr;
  readonly rest?: boolean;
  /* it is taken apart as it comes in */
  readonly parts?: readonly Part[];
  /* it is a field of the object as well, as a parameter with private of TypeScript */
  readonly kept?: boolean;
  /* its decorators */
  readonly marks?: readonly Expr[];
  readonly line?: number;
}
export interface Fn {
  readonly name: string;
  readonly params: readonly Param[];
  readonly body: readonly Step[];
  readonly gives?: TypeSaid;
  readonly marks?: readonly Expr[];
  /* it is of the type, and not of an object of it */
  readonly shared?: boolean;
  /* what it answers is what a member of that name is */
  readonly read?: boolean;
  readonly line?: number;
}
export interface Field {
  readonly name: string;
  readonly type?: TypeSaid;
  readonly first?: Expr;
  readonly shared?: boolean;
  readonly marks?: readonly Expr[];
  readonly line?: number;
}
export interface TypeSeen {
  readonly name: string;
  /* interface, abstract, class, protocol, trait, struct, enum, data */
  readonly form: string;
  readonly bases: readonly string[];
  readonly fields: readonly Field[];
  readonly makes?: Fn;
  /* its functions by their names */
  readonly functions: readonly Fn[];
  /* it only holds values, as a record, or is one of a few, so nothing is put together with it */
  readonly data?: boolean;
  readonly marks?: readonly Expr[];
  readonly line?: number;
}
export interface Import {
  readonly name: string;
  /* the module of the program it is of, by its id, or the package it is of */
  readonly module?: string;
  readonly from: string;
  /* what it is called there; none where it is the module itself */
  readonly what?: string;
  /* it is there for its type alone, so nothing of that module is done */
  readonly typed?: boolean;
}
export interface Module {
  /* unique, and the start of the names of what is in it: atlas.stores.memory */
  readonly id: string;
  readonly file: string;
  readonly imports: readonly Import[];
  /* the modules whose names are all names of this one */
  readonly all?: readonly string[];
  readonly types: readonly TypeSeen[];
  readonly functions: readonly Fn[];
  readonly body: readonly Step[];
}
/* where a program begins: what a module does, and the function that is called then */
export interface Start {
  readonly module: string;
  readonly call?: string;
  readonly label: string;
}
export interface ProgramSeen {
  readonly modules: readonly Module[];
  readonly starts: readonly Start[];
  /* what could not be read */
  readonly notes: ReadonlyArray<{ readonly message: string; readonly file?: string; readonly line?: number }>;
  readonly files: number;
}
