/* The work of the PromQL language beside the service (src/core/platform/service/tool-work.ts): what Prometheus checks
   and completes a query with in its own pages (@prometheus-io/codemirror-promql), used here without a page. It asks no
   Prometheus, so the metrics and labels it offers are those the text names. Nothing here reaches a file, the network or
   a page. */
import { CompletionContext, type Completion, type CompletionResult } from '@codemirror/autocomplete';
import { EditorState } from '@codemirror/state';
import { newCompleteStrategy } from '@prometheus-io/codemirror-promql/dist/esm/complete';
import {
  aggregateOpTerms,
  functionIdentifierTerms,
} from '@prometheus-io/codemirror-promql/dist/esm/complete/promql.terms';
import { Parser } from '@prometheus-io/codemirror-promql/dist/esm/parser';
import { LanguageType, promQLLanguage } from '@prometheus-io/codemirror-promql/dist/esm/promql';
import { TextDocument } from 'vscode-languageserver-textdocument';
import type { ToolWork } from '../../../../../core/platform/service/tool-work';
import type { QueryAsked } from '../../../../libraries/library-language-query/0.0.1/public';

const DOES = new Set(['check', 'complete', 'describe']);
const MOST_FINDINGS = 200;
const MOST_OFFERED = 100;
/* the kinds of the protocol's completion items, by what Prometheus calls what it offers */
const KINDS: Readonly<Record<string, number>> = { function: 3, constant: 21, text: 1 };
const SEVERITY: Readonly<Record<string, number>> = { error: 1, warning: 2, info: 3, hint: 4 };

const language = promQLLanguage(LanguageType.PromQL);
const terms: readonly Completion[] = [...functionIdentifierTerms, ...aggregateOpTerms];

/* a query as Prometheus reads it: a file may begin with comments and end with empty lines */
const stateOf = (text: string): EditorState => EditorState.create({ doc: text, extensions: language });

interface Found {
  readonly from: number;
  readonly to: number;
  readonly severity: string;
  readonly message: string;
}
function check(text: string): readonly Found[] {
  if (!text.replace(/#[^\n]*/g, '').trim()) {
    return [];
  }
  const parser = new Parser(stateOf(text));
  parser.analyze();
  const found = parser.getDiagnostics();
  if (found.length) {
    /* it says the same of a place more than once */
    const said = new Set<string>();
    return found.filter(({ from, to, message }) => {
      const one = `${from}:${to}:${message}`;
      return !said.has(one) && !!said.add(one);
    });
  }
  /* the check of Prometheus says nothing of a query that only ends too early, which its own editor waits with */
  const errors: Found[] = [];
  language.parser.parse(text).iterate({
    enter: node => {
      if (node.type.isError && !errors.length) {
        errors.push({ from: node.from, to: node.to, severity: 'error', message: 'The query is not complete here.' });
      }
    },
  });
  return errors;
}

/* the metrics a text names, as names that stand before a selector or a range */
const metricsIn = (text: string): string[] => {
  const known = new Set(terms.map(one => one.label));
  const names = [...text.replace(/#[^\n]*/g, '').matchAll(/(?<![\w:"'.])([a-zA-Z_:][\w:]*)(?=\s*[{[])/g)];
  return [...new Set(names.map(one => one[1] ?? ''))].filter(name => !known.has(name));
};

/* the labels a text names, in its selectors and after by, without, on and ignoring */
const labelsIn = (text: string): string[] => {
  const words = text.replace(/#[^\n]*/g, '');
  const matched = [...words.matchAll(/[{,]\s*([a-zA-Z_]\w*)\s*(?:=|!)/g)].map(one => one[1] ?? '');
  const grouped = [...words.matchAll(/\b(?:by|without|on|ignoring)\s*\(([^()]*)\)/g)].flatMap(one =>
    (one[1] ?? '').split(',').map(name => name.trim()),
  );
  return [...new Set([...matched, ...grouped])].filter(name => /^[a-zA-Z_]\w*$/.test(name));
};
/* whether a place is where a label is named */
const namesLabel = (before: string): boolean =>
  /\{(?:[^{}"']|"[^"]*"|'[^']*')*$/.test(before)
    ? /[{,]\s*\w*$/.test(before)
    : /\b(?:by|without|on|ignoring)\s*\([^()]*$/.test(before);

async function complete(document: TextDocument, offset: number): Promise<object[]> {
  const text = document.getText();
  const typed = /(?<![\w:])[\w:]*$/.exec(text.slice(0, offset))?.[0] ?? '';
  /* where a name was not begun, as behind an operator, a letter is put in: it offers what goes on after the name before
     the place there. And in the middle of a query that goes on it offers nothing: there the query ends at the place */
  const before = text.slice(0, offset);
  const begins = !typed && /(?:^|[-+*/%^(,=<>!]|\b(?:and|or|unless|bool)\s)\s*$/.test(before) ? 'x' : '';
  const at = async (after: string): Promise<CompletionResult | null> => {
    const state = stateOf(before + begins + after);
    const result = await newCompleteStrategy().promQL(new CompletionContext(state, offset + begins.length, true));
    return result?.options.length ? result : null;
  };
  const answered = (await at(text.slice(offset))) ?? (await at(''));
  /* it says a place before the name now and then; a unit of a duration begins behind its number */
  const from = Math.min(Math.max(answered?.from ?? 0, offset - typed.length), offset);
  const begun = text.slice(from, offset).toLowerCase();
  const others = text.slice(0, offset - typed.length) + text.slice(offset);
  const named: Completion[] = namesLabel(text.slice(0, offset))
    ? labelsIn(others).map(label => ({ label, type: 'constant', detail: 'label' }))
    : answered?.options.some(one => one.type === 'function')
      ? metricsIn(others).map(label => ({ label, type: 'constant', detail: 'metric' }))
      : [];
  const range = { start: document.positionAt(from), end: document.positionAt(offset) };
  const seen = new Set<string>();
  return [...named, ...(answered?.options ?? [])]
    .filter(one => one.type !== 'snippet' && typeof one.apply !== 'function')
    .filter(one => one.label.toLowerCase().startsWith(begun) && !seen.has(one.label) && !!seen.add(one.label))
    .slice(0, MOST_OFFERED)
    .map((one, place) => ({
      label: one.label,
      sortText: String(place).padStart(3, '0'),
      kind: KINDS[one.type ?? ''] ?? 14,
      ...(one.detail ? { detail: one.detail } : {}),
      ...(typeof one.info === 'string' ? { documentation: one.info } : {}),
      textEdit: { range, newText: typeof one.apply === 'string' ? one.apply : one.label },
    }));
}

function describe(document: TextDocument, offset: number): object | null {
  const text = document.getText();
  const from = offset - (/(?<!\w)\w*$/.exec(text.slice(0, offset))?.[0].length ?? 0);
  const word = /^\w+/.exec(text.slice(from))?.[0] ?? '';
  const known = terms.find(one => one.label === word);
  return known && typeof known.info === 'string'
    ? {
        contents: { kind: 'markdown', value: `\`${known.label}\` ${known.detail ?? ''}\n\n${known.info}.` },
        range: { start: document.positionAt(from), end: document.positionAt(from + word.length) },
      }
    : null;
}

export const work: ToolWork = {
  run: request => {
    const asked = request as Partial<QueryAsked> | null;
    if (typeof asked?.text !== 'string' || !DOES.has(String(asked.do))) {
      throw new Error('The PromQL language was asked something it does not answer.');
    }
    const document = TextDocument.create('file:///query.promql', 'promql', 1, asked.text);
    if (asked.do === 'check') {
      return check(asked.text)
        .slice(0, MOST_FINDINGS)
        .map(({ from, to, severity, message }) => ({
          range: { start: document.positionAt(from), end: document.positionAt(to) },
          severity: SEVERITY[severity] ?? 1,
          message,
        }));
    }
    if (!asked.position) {
      return null;
    }
    const offset = document.offsetAt(asked.position);
    return asked.do === 'complete' ? complete(document, offset) : describe(document, offset);
  },
};
