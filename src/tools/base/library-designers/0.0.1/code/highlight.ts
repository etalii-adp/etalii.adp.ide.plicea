/* The highlighting of the code designer (etalii.adp spec 110, FR-024): a text as lines with its strings, numbers,
   comments and keywords marked. The page's text editor highlights with it as well, and so does a tool that shows a
   text of its own (a query, a schema as JSON). */
import { escapeHtml } from '../../../../../core/client/common/tool/kit';
import type { Language } from '../../../../../core/platform/client/language';

/* the keywords of a language, as what marks them in a line that has its strings and numbers marked already */
const keywordsOf = (language: Language): RegExp =>
  new RegExp(`(<span[^>]*>.*?</span>)|\\b(${language.words})\\b`, language.anyCase ? 'gi' : 'g');
/* the comment a line ends with, in a text of no language */
const COMMENT = /^(.*?)((?:--|#|\/\/) .*|#$)$/;

/* a text as highlighted lines: strings, numbers and comments, the keywords of its language, and without a language the
   keys of a .adp file */
export function highlight(source: string, language?: Language): string {
  const plain = !language || !!language.keys;
  const keywords = language?.words ? keywordsOf(language) : undefined;
  const marks = plain
    ? /(&quot;[^&]*?&quot;|'[^']*')|\b(\d+(?:\.\d+)?)\b|^(\s*(?:-\s*)?)([\w.@-]+)(:)(?=\s|$)/g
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
          (_all, span?: string, word?: string) => span || `<span class="kw">${word}</span>`,
        );
      }
      return `<div>${code}${comment ? `<span class="cm">${escapeHtml(comment)}</span>` : ''}</div>`;
    })
    .join('');
}
