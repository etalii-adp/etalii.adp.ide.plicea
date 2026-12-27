/* What of the language service of Azure Data Explorer (@kusto/language-service-next) this tool uses. The package is C#
   compiled to JavaScript by Bridge.NET: two scripts that put what they hold on the global scope, with types of 1.7 MB
   that name everything of it. What is used is named here instead. */
import '@kusto/language-service-next/bridge.min.js';
import '@kusto/language-service-next/Kusto.Language.Bridge.min.js';

export interface KustoDiagnostic {
  readonly Code: string;
  readonly Severity: string;
  readonly Message: string;
  readonly Start: number;
  readonly Length: number;
}
export interface KustoCompletion {
  readonly DisplayText: string;
  readonly MatchText: string;
  readonly BeforeText: string;
  readonly AfterText: string | null;
  readonly Kind: number;
}
interface KustoService {
  GetDiagnostics: () => object;
  GetCompletionItems: (offset: number) => { readonly Items: object; readonly EditStart: number };
  GetQuickInfo: (offset: number) => { readonly Text: string | null } | null;
}
/** One query of a file: queries are divided by empty lines. */
export interface KustoBlock {
  readonly Service: KustoService;
}
export interface KustoScript {
  readonly Blocks: object;
  GetBlockAtPosition: (offset: number) => KustoBlock | null;
}
export interface KustoGlobals {
  WithDatabase: (database: object) => KustoGlobals;
}
interface Kusto {
  readonly GlobalState: { readonly Default: KustoGlobals };
  readonly Symbols: {
    readonly TableSymbol: { From: (columns: string) => { WithName: (name: string) => object } };
    readonly DatabaseSymbol: { readonly ctor: new (name: string, members: object[]) => object };
  };
  readonly Editor: {
    readonly CodeScript: { From$1: (text: string, globals: KustoGlobals) => KustoScript };
    readonly CompletionKind: Readonly<
      Record<
        | 'Column'
        | 'Table'
        | 'BuiltInFunction'
        | 'LocalFunction'
        | 'DatabaseFunction'
        | 'AggregateFunction'
        | 'Parameter'
        | 'Variable',
        number
      >
    >;
  };
}

const scope = globalThis as typeof globalThis & {
  readonly Kusto: { readonly Language: Kusto };
  readonly Bridge: { toArray: (list: object) => unknown[] };
};
export const kusto = scope.Kusto.Language;
/** A list of the package as an array. */
export const listed = <T>(list: object): T[] => scope.Bridge.toArray(list) as T[];
