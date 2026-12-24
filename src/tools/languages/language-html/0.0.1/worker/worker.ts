/* The work of the HTML language beside the service (src/core/platform/service/tool-work.ts): what a place of an HTML
   text may hold and what is at a place are answered here by the HTML language service of Visual Studio Code
   (vscode-html-languageservice), so that neither typing nor the storage waits for it, and so that the service is
   loaded only when an HTML file is shown. That service finds nothing wrong in a text, so the tags that do not match
   are found here (tags.ts), with its reader of HTML. Nothing here reaches a file, the network or a page. */
import * as packaged from 'vscode-html-languageservice';
import type { CompletionItem, LanguageService, MarkupContent } from 'vscode-html-languageservice';
import type { ToolWork } from '../../../../../core/platform/service/tool-work';
import { MOST_FINDINGS, MOST_OFFERED, type HtmlAsked } from '../asked';
import { unmatched, type TagRead } from '../tags';

/* The package is CommonJS where Node.js loads it by itself, as in the unit tests, which hands all of it over as its
   default; bundled, it is the package's own modules, with each name exported. */
const { getLanguageService, TextDocument, TokenType } =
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

const offeredOf = (item: CompletionItem, here: { line: number; character: number }): object => {
  const edit = item.textEdit;
  const range = edit ? ('range' in edit ? edit.range : edit.replace) : { start: here, end: here };
  const documentation = said(item.documentation);
  return {
    label: item.label,
    ...(documentation ? { documentation } : {}),
    kind: item.kind ?? 12,
    textEdit: { range, newText: plain(edit?.newText ?? item.insertText ?? item.label) },
  };
};

/* the tags of a text in the order they are written, as the service's reader of HTML finds them */
function tagsOf(one: LanguageService, text: string): TagRead[] {
  const scanner = one.createScanner(text);
  const tags: TagRead[] = [];
  let opening: { name: string; from: number } | undefined;
  for (let token = scanner.scan(); token !== TokenType.EOS; token = scanner.scan()) {
    if (token === TokenType.StartTag) {
      opening = { name: scanner.getTokenText().toLowerCase(), from: scanner.getTokenOffset() };
    } else if (token === TokenType.StartTagClose && opening) {
      tags.push({ ...opening, to: opening.from + opening.name.length, is: 'opens' });
      opening = undefined;
    } else if (token === TokenType.StartTagSelfClose) {
      opening = undefined;
    } else if (token === TokenType.EndTag) {
      const name = scanner.getTokenText().toLowerCase();
      tags.push({ name, from: scanner.getTokenOffset(), to: scanner.getTokenEnd(), is: 'closes' });
    }
  }
  return tags;
}

export const work: ToolWork = {
  run: request => {
    const asked = request as Partial<HtmlAsked> | null;
    if (!asked || typeof asked.text !== 'string' || !DOES.has(String(asked.do))) {
      throw new Error('The HTML language was asked something it does not answer.');
    }
    service ??= getLanguageService();
    const document = TextDocument.create('file:///text.html', 'html', 1, asked.text);
    if (asked.do === 'check') {
      return unmatched(tagsOf(service, asked.text))
        .slice(0, MOST_FINDINGS)
        .map(({ from, to, severity, message, code }) => ({
          range: { start: document.positionAt(from), end: document.positionAt(to) },
          severity,
          message,
          code,
        }));
    }
    const { position } = asked as Extract<HtmlAsked, { position: unknown }>;
    const read = service.parseHTMLDocument(document);
    if (asked.do === 'complete') {
      return service
        .doComplete(document, position, read)
        .items.slice(0, MOST_OFFERED)
        .map(item => offeredOf(item, position));
    }
    const hover = service.doHover(document, position, read);
    const contents = hover
      ? (Array.isArray(hover.contents) ? hover.contents : [hover.contents])
          .map(part => said(typeof part === 'string' ? part : (part as MarkupContent)))
          .filter(Boolean)
          .join('\n\n')
      : '';
    return contents && hover?.range ? { contents: { kind: 'markdown', value: contents }, range: hover.range } : null;
  },
};
