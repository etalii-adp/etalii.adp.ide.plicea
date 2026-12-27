/* The work of the GraphQL language beside the service (src/core/platform/service/tool-work.ts): the language service of
   the GraphQL Foundation (graphql-language-service) says what is wrong in a text, what a place may hold and what is at
   it, against the schema near the query. Without one, and in a schema itself, a text is checked for its form alone.
   Nothing here reaches a file, the network or a page. */
import {
  buildASTSchema,
  isTypeSystemDefinitionNode,
  isTypeSystemExtensionNode,
  parse,
  type GraphQLSchema,
} from 'graphql';
import { getAutocompleteSuggestions, getDiagnostics, getHoverInformation, Position } from 'graphql-language-service';
import { TextDocument } from 'vscode-languageserver-textdocument';
import type { ToolWork } from '../../../../../core/platform/service/tool-work';
import type { QueryAsked } from '../../../../libraries/library-language-query/0.0.1/public';

const DOES = new Set(['check', 'complete', 'describe']);
const MOST_FINDINGS = 200;
const MOST_OFFERED = 100;

/* the schema is made once for each text of it; one that cannot be read is none */
let kept: { readonly text: string; readonly schema: GraphQLSchema | undefined } | undefined;
function schemaOf(text: string | undefined): GraphQLSchema | undefined {
  if (text === undefined) {
    return undefined;
  }
  if (kept?.text !== text) {
    let schema: GraphQLSchema | undefined;
    try {
      schema = buildASTSchema(parse(text), { assumeValid: true, assumeValidSDL: true });
    } catch {
      schema = undefined;
    }
    kept = { text, schema };
  }
  return kept.schema;
}
/* whether a text describes types itself, which no other schema is held against */
function describesTypes(text: string): boolean {
  try {
    return parse(text, { noLocation: true }).definitions.some(
      one => isTypeSystemDefinitionNode(one) || isTypeSystemExtensionNode(one),
    );
  } catch {
    return /^[ \t]*(?:extend[ \t]+)?(?:type|interface|input|enum|union|scalar|schema|directive)\b/m.test(text);
  }
}
const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value));
/* the service answers functions of a schema that is not there with an error, which is no answer */
function orNone<R>(run: () => R): R | undefined {
  try {
    return run();
  } catch {
    return undefined;
  }
}

function check(text: string, schema: GraphQLSchema | undefined): unknown {
  /* a text of comments alone is a query that is not written yet */
  if (!text.replace(/#[^\n]*/g, '').trim()) {
    return [];
  }
  return getDiagnostics(text, schema)
    .slice(0, MOST_FINDINGS)
    .map(({ range, severity, message }) => ({
      range: plain(range),
      severity,
      message: message.replace(/^Syntax Error: /, ''),
    }));
}

export const work: ToolWork = {
  run: request => {
    const asked = request as Partial<QueryAsked> | null;
    if (typeof asked?.text !== 'string' || !DOES.has(String(asked.do))) {
      throw new Error('The GraphQL language was asked something it does not answer.');
    }
    const { text, position } = asked;
    const schema = describesTypes(text) ? undefined : schemaOf(asked.schema);
    if (asked.do === 'check') {
      return check(text, schema);
    }
    if (!position) {
      return null;
    }
    const at = new Position(position.line, position.character);
    const document = TextDocument.create('file:///query.graphql', 'graphql', 1, text);
    const offset = document.offsetAt(position);
    if (asked.do === 'complete') {
      const typed = /(?<![$@\w])[$@\w]*$/.exec(text.slice(0, offset))?.[0] ?? '';
      const range = { start: document.positionAt(offset - typed.length), end: position };
      /* without a schema the service still offers the words a text may begin with */
      const offered = orNone(() => getAutocompleteSuggestions(schema as GraphQLSchema, text, at)) ?? [];
      return offered
        .filter(one => one.label.toLowerCase().startsWith(typed.toLowerCase()))
        .slice(0, MOST_OFFERED)
        .map(one => ({
          label: one.label,
          kind: one.kind ?? 5,
          /* what every type has comes behind what this one has */
          sortText: `${one.label.startsWith('__') ? 1 : 0}${one.label}`,
          ...(one.detail ? { detail: String(one.detail) } : {}),
          ...(typeof one.documentation === 'string' && one.documentation ? { documentation: one.documentation } : {}),
          textEdit: { range, newText: one.label },
        }));
    }
    if (!schema) {
      return null;
    }
    const said = orNone(() => getHoverInformation(schema, text, at, undefined, { useMarkdown: true }));
    const value = typeof said === 'string' ? said.trim() : '';
    return value ? { contents: { kind: 'markdown', value } } : null;
  },
};
