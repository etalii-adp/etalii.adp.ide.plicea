/* The work of the CSS language beside the service (src/core/platform/service/tool-work.ts): a CSS text is checked,
   completed and described here by the CSS language service of Visual Studio Code (vscode-css-languageservice), so
   that neither typing nor the storage waits for it, and so that the service is loaded only when a CSS file is shown.
   Nothing here reaches a file, the network or a page. */
import * as packaged from 'vscode-css-languageservice';
import type { CompletionItem, Diagnostic, LanguageService, MarkupContent } from 'vscode-css-languageservice';
import type { ToolWork } from '../../../../../core/platform/service/tool-work';
import { MOST_FINDINGS, MOST_OFFERED, type CssAsked } from '../asked';

/* The package is CommonJS where Node.js loads it by itself, as in the unit tests, which hands all of it over as its
   default; bundled, it is the package's own modules, with each name exported. */
const { getCSSLanguageService, TextDocument } =
  (packaged as unknown as { default?: typeof packaged }).default ?? packaged;

let service: LanguageService | undefined;
const DOES = new Set(['check', 'complete', 'describe']);

/* what the service says as Markdown, without the pictures it draws in it: a page shows it as text */
const PICTURE = /!\[[^\]\n]*\]\([^)\n]*\)/g;
const said = (text: string | MarkupContent | undefined): string =>
  (typeof text === 'string' ? text : (text?.value ?? ''))
    .replace(PICTURE, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/* a snippet of the service as the plain text it comes to: ${1:text} is text, $1 is nothing */
const plain = (snippet: string): string =>
  snippet
    .replace(/\$\{\d+:((?:\\.|[^}\\])*)\}/g, '$1')
    .replace(/\$\{\d+\|([^,|}]*)(?:[,|][^}]*)?\}/g, '$1')
    .replace(/\$\d+/g, '')
    .replace(/\\([$}\\])/g, '$1');

const findingOf = ({ range, severity, message, code }: Diagnostic): object => ({
  range,
  severity: severity === 1 ? 1 : 2,
  message: message.charAt(0).toUpperCase() + message.slice(1),
  ...(code === undefined ? {} : { code: String(code) }),
});

const offeredOf = (item: CompletionItem, here: { line: number; character: number }): object => {
  const edit = item.textEdit;
  const range = edit ? ('range' in edit ? edit.range : edit.replace) : { start: here, end: here };
  const documentation = said(item.documentation);
  return {
    label: item.label,
    ...(item.detail ? { detail: item.detail } : {}),
    ...(documentation ? { documentation } : {}),
    kind: item.kind ?? 12,
    ...(item.sortText ? { sortText: item.sortText } : {}),
    textEdit: { range, newText: plain(edit?.newText ?? item.insertText ?? item.label) },
  };
};

export const work: ToolWork = {
  run: request => {
    const asked = request as Partial<CssAsked> | null;
    if (!asked || typeof asked.text !== 'string' || !DOES.has(String(asked.do))) {
      throw new Error('The CSS language was asked something it does not answer.');
    }
    service ??= getCSSLanguageService();
    const document = TextDocument.create('file:///text.css', 'css', 1, asked.text);
    const sheet = service.parseStylesheet(document);
    if (asked.do === 'check') {
      return service.doValidation(document, sheet).slice(0, MOST_FINDINGS).map(findingOf);
    }
    const { position } = asked as Extract<CssAsked, { position: unknown }>;
    if (asked.do === 'complete') {
      return service
        .doComplete(document, position, sheet)
        .items.slice(0, MOST_OFFERED)
        .map(item => offeredOf(item, position));
    }
    const hover = service.doHover(document, position, sheet);
    const contents = hover
      ? (Array.isArray(hover.contents) ? hover.contents : [hover.contents])
          .map(part => said(typeof part === 'string' ? part : (part as MarkupContent)))
          .filter(Boolean)
          .join('\n\n')
      : '';
    return contents && hover?.range ? { contents: { kind: 'markdown', value: contents }, range: hover.range } : null;
  },
};
