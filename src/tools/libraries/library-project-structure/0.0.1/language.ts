/* What a language says of itself to the canvas of a project's structure: the tool of each language states one, and the
   canvas, its agent functions, its checks and its collaboration are made of it (view, agent, checks, items, collaborate).
   Nothing in this library knows a language. */
import type { KindName } from '../../../../core/platform/shapes';
import type { SourceDeclaration, TypeForm } from './source';

export interface StructureLanguage {
  /* the name of the kind its canvases are of, and that kind as a file names it: adp/<called>@<version> */
  readonly kind: KindName;
  readonly fileKind: string;
  /* the language as a person calls it: C#, TypeScript */
  readonly name: string;
  /* the project a canvas is of, in the middle of a sentence: a .NET project */
  readonly project: string;
  /* the sections of the Toolbox with what the source declares, each with the forms it lists */
  readonly sections: ReadonlyArray<{ readonly title: string; readonly forms: readonly TypeForm[] }>;
  /* the files of the source: their kinds in the hierarchy, their endings, and which folders are made by a build */
  readonly files: { readonly kinds: readonly KindName[]; readonly endings: readonly string[]; readonly made: RegExp };
  /* what a file declares, by its text and its path from the folder of the canvas */
  readonly typesIn: (text: string, file: string) => readonly SourceDeclaration[];
  /* the types of all files as they show, where the source writes one in several files */
  readonly joined?: <T extends SourceDeclaration>(types: readonly T[]) => readonly T[];
  /* what a type is in (Namespace), what is said where it is in none, and what its bases are called by its form */
  readonly around: { readonly called: string; readonly none: string };
  readonly basesOf: (form: string) => string;
  /* what the agent is told: the name of its functions' group, what the canvas shows, and a type and its file as an example */
  readonly agent: {
    readonly name: string;
    readonly shows: string;
    readonly example: {
      readonly type: string;
      readonly full: string;
      readonly file: string;
      readonly other: string;
      readonly otherFile: string;
    };
  };
}

/** Whether a path from the folder of a canvas is of a source file a person wrote at or below it. */
export const isSourcePath = (language: StructureLanguage, path: string): boolean =>
  language.files.endings.some(ending => path.toLowerCase().endsWith(ending)) &&
  !path.startsWith('../') &&
  !language.files.made.test(path);
