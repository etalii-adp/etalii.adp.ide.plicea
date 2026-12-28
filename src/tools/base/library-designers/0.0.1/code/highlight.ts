/* The highlighting of the code designer (etalii.adp spec 110, FR-024): a text as lines with its strings, numbers,
   comments and keywords marked. The page's text editor highlights with it as well, and so does a tool that shows a
   text of its own (a query, a schema as JSON). */
import { escapeHtml } from '../../../../../core/client/portal/tool/kit';
import { elementClass, type Language, type TextGrammar } from '../../../../../core/platform/client/language';
import { piecesOf } from './pieces';
import { nonEmpty } from '../../../../../core/platform/present';

/* the keywords of a language, as what marks them in a line that has its strings and numbers marked already */
const keywordsOf = (language: Language): RegExp =>
  new RegExp(`(<span[^>]*>.*?</span>)|\\b(${language.words})\\b`, language.anyCase ? 'gi' : 'g');
/* the comment a line ends with, in a text of no language */
const COMMENT = /^(.*?)((?:--|#|\/\/) .*|#$)$/;

/* a text as lines whose pieces have the class of the element they are, by the grammar of its language */
const marked = (source: string, grammar: TextGrammar): string =>
  `<div>${piecesOf(source, grammar)
    .map(({ text, as }) => {
      const [open, close] = as ? [`<span class="${elementClass(as)}">`, '</span>'] : ['', ''];
      /* a piece of more lines than one, as a comment, is one of each line */
      return text
        .split('\n')
        .map(line => (line ? open + escapeHtml(line) + close : ''))
        .join('</div><div>');
    })
    .join('')}</div>`;

/* a text as highlighted lines: by the grammar of its language where that has one, and else its strings, numbers and
   comments, the keywords of its language, and without a language the keys of a .adp file */
export function highlight(source: string, language?: Language): string {
  if (language?.grammar) {
    return marked(source, language.grammar);
  }
  const plain = !language || !!language.keys;
  const keywords = language?.words ? keywordsOf(language) : undefined;
  const marks = plain
    ? /(&quot;(?:(?!&quot;).)*&quot;|'[^']*')|\b(\d+(?:\.\d+)?)\b|^(\s*(?:-\s*)?)([\w.@-]+)(:)(?=\s|$)/g
    : /(&quot;(?:(?!&quot;).)*&quot;|'[^']*')|(?<![\w.])(\d+(?:\.\d+)?)\b/g;
  return source
    .split('\n')
    .map(line => {
      const match = line.match(language?.comment ?? COMMENT);
      const comment = match ? match[2] : '';
      const before = escapeHtml(match ? match[1] : line);
      let code = language?.prose
        ? before
        : before.replace(
            marks,
            (_all, quoted?: string, numeral?: string, lead?: string, key?: string, colon?: string) =>
              quoted
                ? `<span class="s">${quoted}</span>`
                : numeral
                  ? `<span class="nu">${numeral}</span>`
                  : `${lead}<span class="ky">${key}</span>${colon}`,
          );
      if (keywords) {
        code = code.replace(
          keywords,
          (_all, span?: string, word?: string) => nonEmpty(span) ?? `<span class="kw">${word}</span>`,
        );
      }
      return `<div>${code}${comment ? `<span class="cm">${escapeHtml(comment)}</span>` : ''}</div>`;
    })
    .join('');
}
