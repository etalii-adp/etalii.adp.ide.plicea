/* The work of the KQL language beside the service (src/core/platform/service/tool-work.ts): the language service of
   Azure Data Explorer says what is wrong in the queries of a file, what a place may hold and what is at it. The tables
   it knows are those the schema near the query creates (`schema.kql`), with `.create table` commands; without a schema a
   table it does not know is no mistake. Nothing here reaches a file, the network or a page. */
import { TextDocument } from 'vscode-languageserver-textdocument';
import type { ToolWork } from '../../../../../core/platform/service/tool-work';
import type { QueryAsked } from '../../../../libraries/library-language-query/0.0.1/public';
import {
  kusto,
  listed,
  type KustoBlock,
  type KustoCompletion,
  type KustoDiagnostic,
  type KustoGlobals,
  type KustoScript,
} from './kusto';

const DOES = new Set(['check', 'complete', 'describe']);
const MOST_FINDINGS = 200;
const MOST_OFFERED = 100;
const SEVERITY: Readonly<Record<string, number>> = { Error: 1, Warning: 2, Suggestion: 3, Information: 3, Hidden: 4 };
/* what is found where a table, a database or a cluster is not known (KS204, KS205, KS206, KS207 of the package) */
const NOT_KNOWN =
  /^The name '.*' (?:does not refer to any known (?:table|database|cluster)|either does not refer to a reachable)/;

const { CompletionKind } = kusto.Editor;
/* the kinds of the protocol's completion items, by the kinds of the package; any other is a keyword */
const KINDS = new Map<number, number>([
  [CompletionKind.Column, 5],
  [CompletionKind.Table, 7],
  [CompletionKind.BuiltInFunction, 3],
  [CompletionKind.LocalFunction, 3],
  [CompletionKind.DatabaseFunction, 3],
  [CompletionKind.AggregateFunction, 3],
  [CompletionKind.Parameter, 6],
  [CompletionKind.Variable, 6],
]);

/* the tables a schema creates: `.create table Readings (at: datetime, load: real)`, and .create-merge */
const CREATES = /^[ \t]*\.create(?:-merge)? table (?:\['([^'\n]+)'\]|([\w-]+))\s*\(([^()]*)\)/gm;
let kept: { readonly schema: string; readonly globals: KustoGlobals } | undefined;
function globalsOf(schema: string | undefined): KustoGlobals {
  if (schema === undefined) {
    return kusto.GlobalState.Default;
  }
  if (kept?.schema !== schema) {
    const tables = [...schema.matchAll(CREATES)].map(([, quoted, name = '', columns]) =>
      kusto.Symbols.TableSymbol.From(`(${columns})`).WithName(quoted ?? name),
    );
    kept = {
      schema,
      globals: kusto.GlobalState.Default.WithDatabase(new kusto.Symbols.DatabaseSymbol.ctor('schema', tables)),
    };
  }
  return kept.globals;
}

function check(script: KustoScript, document: TextDocument, known: boolean): object[] {
  return listed<KustoBlock>(script.Blocks)
    .flatMap(block => listed<KustoDiagnostic>(block.Service.GetDiagnostics()))
    .filter(one => known || !NOT_KNOWN.test(one.Message))
    .slice(0, MOST_FINDINGS)
    .map(one => ({
      range: { start: document.positionAt(one.Start), end: document.positionAt(one.Start + one.Length) },
      severity: SEVERITY[one.Severity] ?? 1,
      message: one.Message,
      code: one.Code,
    }));
}

function complete(script: KustoScript, document: TextDocument, offset: number): object[] {
  const answered = script.GetBlockAtPosition(offset)?.Service.GetCompletionItems(offset);
  if (!answered) {
    return [];
  }
  const typed = document.getText().slice(answered.EditStart, offset).toLowerCase();
  const range = { start: document.positionAt(answered.EditStart), end: document.positionAt(offset) };
  return listed<KustoCompletion>(answered.Items)
    .filter(one => one.MatchText.toLowerCase().startsWith(typed))
    .slice(0, MOST_OFFERED)
    .map((one, at) => ({
      label: one.DisplayText,
      kind: KINDS.get(one.Kind) ?? 14,
      sortText: String(at).padStart(3, '0'),
      /* the package begins the next line of the query after a table, which a person does not ask for */
      textEdit: {
        range,
        newText: (`${one.BeforeText.trimEnd()}${(one.AfterText ?? '').trimStart()}`.split('\n')[0] ?? '').trimEnd(),
      },
    }));
}

export const work: ToolWork = {
  run: request => {
    const asked = request as Partial<QueryAsked> | null;
    if (typeof asked?.text !== 'string' || !DOES.has(String(asked.do))) {
      throw new Error('The KQL language was asked something it does not answer.');
    }
    /* the package counts a line's end as one or two letters as they are, so a place is the same in both */
    const document = TextDocument.create('file:///query.kql', 'kql', 1, asked.text);
    const script = kusto.Editor.CodeScript.From$1(asked.text, globalsOf(asked.schema));
    if (asked.do === 'check') {
      return check(script, document, asked.schema !== undefined);
    }
    if (!asked.position) {
      return null;
    }
    const offset = document.offsetAt(asked.position);
    if (asked.do === 'complete') {
      return complete(script, document, offset);
    }
    const text = script.GetBlockAtPosition(offset)?.Service.GetQuickInfo(offset)?.Text?.trim();
    return text ? { contents: { kind: 'markdown', value: text } } : null;
  },
};
