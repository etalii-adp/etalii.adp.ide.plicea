/* What a language is to the diagram: its words. The tool of a language says them (as code-dotnet-dependencies), and brings
   the reader of its source as a call of its service (calls.ts). */
import type { LifeWords } from './composition/examined';

export interface DependenciesLanguage {
  /* as the file of the diagram names it */
  readonly id: string;
  /* as a person knows it: C# */
  readonly name: string;
  /* the type of the tool, which its calls are asked of: adp/code-dotnet-dependencies */
  readonly tool: string;
  readonly lives: LifeWords;
  /* how long each of them is, in a sentence of the legend */
  readonly means: LifeWords;
  /* what a card answers for, with its letter: an interface of C#, a protocol of Python, a trait of Rust */
  readonly service: { readonly one: string; readonly many: string; readonly letter: string };
  /* a class, or whatever the language makes its objects of */
  readonly type: { readonly one: string; readonly many: string };
  /* what gets in by each way: a constructor parameter, a property, a field */
  readonly ways: Readonly<Record<'constructor' | 'property' | 'field', string>>;
  /* what has to be on a computer for the source to be read there, as "the .NET SDK" */
  readonly needs: string;
}
