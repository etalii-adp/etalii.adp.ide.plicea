/* The work of the Cypher language beside the service (src/core/platform/service/tool-work.ts): the language support of
   Neo4j (@neo4j-cypher/language-support) says what is wrong in a text and what a place may hold. It is given the
   functions and procedures every Neo4j database has, and the labels, relationship types and properties the text names,
   since it reaches no database. Nothing here reaches a file, the network or a page. */
import {
  autocomplete,
  lintCypherQuery,
  testData,
  type DbSchema,
  type Neo4jFunction,
} from '@neo4j-cypher/language-support';
import { TextDocument } from 'vscode-languageserver-textdocument';
import type { ToolWork } from '../../../../../core/platform/service/tool-work';
import type { QueryAsked } from '../../../../libraries/library-language-query/0.0.1/public';

const DOES = new Set(['check', 'complete', 'describe']);
const MOST_FINDINGS = 200;
const MOST_OFFERED = 100;

/* The package carries what one database answers when it is asked for its functions and procedures. Those that come with
   Neo4j are kept, and those of its plugins (apoc and others) and all of that database's own data are left out. */
const functions: Record<string, Neo4jFunction> = Object.fromEntries(
  Object.entries(testData.mockSchema.functions ?? {}).filter(([, one]) => one.isBuiltIn),
);
const procedures = Object.fromEntries(
  Object.entries(testData.mockSchema.procedures ?? {}).filter(([name]) => /^(?:db|dbms|tx)\./.test(name)),
);

const namesIn = (text: string, pattern: RegExp): string[] => [
  ...new Set([...text.matchAll(pattern)].map(one => one[1] ?? '')),
];
/* a name that is still being typed is no name of the text yet */
const schemaIn = (text: string): DbSchema => ({
  functions,
  procedures,
  labels: namesIn(text, /\([^()[\]{}]*?:\s*`?([\p{L}_][\p{L}\p{N}_]*)/gu),
  relationshipTypes: namesIn(text, /\[[^()[\]{}]*?:\s*`?([\p{L}_][\p{L}\p{N}_]*)/gu),
  propertyKeys: [
    ...new Set([
      ...namesIn(text, /[\p{L}\p{N}_]\.([\p{L}_][\p{L}\p{N}_]*)(?!\s*[(.])/gu),
      ...namesIn(text, /[{,]\s*([\p{L}_][\p{L}\p{N}_]*)\s*:/gu),
    ]),
  ],
  parameters: Object.fromEntries(namesIn(text, /\$([\p{L}_][\p{L}\p{N}_]*)/gu).map(name => [name, ''])),
});

/* a snippet as the plain text it comes to: ${1:text} is text, ${1: } and $1 are nothing */
const plain = (snippet: string): string =>
  snippet.replace(/\$\{\d+:([^}]*)\}/g, (_, text: string) => text.trim()).replace(/\$\d+/g, '');

const said = (one: Neo4jFunction): string => `\`${one.signature}\`\n\n${one.description}`;

function complete(document: TextDocument, offset: number): object[] {
  const text = document.getText();
  const typed = /(?<![\p{L}\p{N}_])[\p{L}\p{N}_]*$/u.exec(text.slice(0, offset))?.[0] ?? '';
  const others = text.slice(0, offset - typed.length) + text.slice(offset);
  const range = { start: document.positionAt(offset - typed.length), end: document.positionAt(offset) };
  return autocomplete(text.slice(0, offset), schemaIn(others), offset, true)
    .filter(one => one.label.toLowerCase().startsWith(typed.toLowerCase()))
    .slice(0, MOST_OFFERED)
    .map(one => {
      const known = one.kind === 3 ? functions[one.label] : undefined;
      return {
        label: one.label,
        kind: one.kind ?? 14,
        ...(known ? { detail: known.signature, documentation: known.description } : {}),
        ...(one.sortText ? { sortText: one.sortText } : {}),
        textEdit: { range, newText: plain(one.insertText ?? one.label) },
      };
    });
}

function describe(document: TextDocument, offset: number): object | null {
  const text = document.getText();
  const from = offset - (/(?<![\p{L}\p{N}_.])[\p{L}\p{N}_.]*$/u.exec(text.slice(0, offset))?.[0].length ?? 0);
  const word = /^[\p{L}\p{N}_.]+/u.exec(text.slice(from))?.[0] ?? '';
  const known = Object.values(functions).find(one => one.name.toLowerCase() === word.toLowerCase());
  if (!known || !/^\s*\(/.test(text.slice(from + word.length))) {
    return null;
  }
  return {
    contents: { kind: 'markdown', value: said(known) },
    range: { start: document.positionAt(from), end: document.positionAt(from + word.length) },
  };
}

export const work: ToolWork = {
  run: request => {
    const asked = request as Partial<QueryAsked> | null;
    if (typeof asked?.text !== 'string' || !DOES.has(String(asked.do))) {
      throw new Error('The Cypher language was asked something it does not answer.');
    }
    if (asked.do === 'check') {
      /* a text of comments alone is a query that is not written yet */
      if (!asked.text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '').trim()) {
        return [];
      }
      return lintCypherQuery(asked.text, { functions, procedures })
        .slice(0, MOST_FINDINGS)
        .map(({ range, severity, message }) => ({ range, severity: severity ?? 1, message }));
    }
    if (!asked.position) {
      return null;
    }
    const document = TextDocument.create('file:///query.cypher', 'cypher', 1, asked.text);
    const offset = document.offsetAt(asked.position);
    return asked.do === 'complete' ? complete(document, offset) : describe(document, offset);
  },
};
