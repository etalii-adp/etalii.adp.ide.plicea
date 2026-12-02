/* Editor: plain text with light highlighting. It shows the stored form of an item, and the files of the File System
   view. The languages it knows are those the tools say (tools-language.ts in the folder of a tool). */
import { h } from 'preact';
import { draw, escapeHtml } from '../../common/dom';
import { LANGUAGES } from '../../tools/adp/tools-languages';
import type { Language } from '../../tools/language';
import { binary, disk, fileOf, ownerOf } from '../model';
import { project } from '../storage';
import { Code } from './code.tsx';
import type { Tool } from './shared';

/* the keywords of a language, as what marks them in a line that has its strings and numbers marked already */
const keywordsOf = (language: Language): RegExp =>
  new RegExp(`(<span[^>]*>.*?</span>)|\\b(${language.words})\\b`, language.anyCase ? 'gi' : 'g');
/* the comment a line ends with, in a text of no language */
const COMMENT = /^(.*?)((?:--|#|\/\/) .*|#$)$/;
/* a file of settings such as a project file, which is of no tool: it has no keywords, and its comments start with # */
const SETTINGS: Language = { endings: [], words: '', comment: /^(|.*?\s)(#.*)$/ };

/* a text as highlighted lines: strings, numbers and comments, the keywords of its language, and without a language the
   keys of a .adp file */
export function highlight(source: string, language?: Language): string {
  const plain = !language || !!language.keys;
  const keywords = language?.words ? keywordsOf(language) : undefined;
  const marks = plain
    ? /(&quot;[^&]*?&quot;|'[^']*')|\b(\d+(?:\.\d+)?)\b|^(\s*-?\s*)([\w.@-]+)(:)(?=\s|$)/g
    : /(&quot;(?:(?!&quot;).)*&quot;|'[^']*')|(?<![\w.])(\d+(?:\.\d+)?)\b/g;
  return source
    .split('\n')
    .map(line => {
      const match = line.match(language?.comment ?? COMMENT);
      const comment = match ? match[2] : '';
      let code = escapeHtml(match ? match[1] : line).replace(
        marks,
        (_all, quoted?: string, numeral?: string, lead?: string, key?: string, colon?: string) =>
          quoted
            ? `<span class="s">${quoted}</span>`
            : numeral
              ? `<span class="nu">${numeral}</span>`
              : `${lead}<span class="ky">${key}</span>${colon}`,
      );
      if (keywords)
        code = code.replace(
          keywords,
          (_all, span?: string, word?: string) => span || `<span class="kw">${word}</span>`,
        );
      return `<div>${code}${comment ? `<span class="cm">${escapeHtml(comment)}</span>` : ''}</div>`;
    })
    .join('');
}

/* what a file is highlighted as: the language its name ends as, or else as the storage says of the file */
const languageOf = (name: string, said = ''): Language | undefined =>
  LANGUAGES.find(language => language.endings.some(ending => name.endsWith(ending))) ??
  (said === 'settings' ? SETTINGS : undefined);

/* The editor of a kind. The text of an item is of the language of the kind, where its tool says one, and else of the
   language the name it has on disk ends as; a file of the File System view is of the language of its own name. */
export const codeTool =
  (of?: Language): Tool =>
  (area, item) => {
    const isBinary = binary(item);
    /* a binary file has no text to ask for; of anything else the text may still be on its way */
    const file = item.pseudo && !isBinary ? project.content.file(ownerOf(item), fileOf(item)) : undefined;
    const text = isBinary ? '' : item.pseudo ? file?.text : project.content.text(item);
    /* a file that is not text, is too large or could not be read says so, and nothing of it is shown */
    const why = isBinary ? '' : (item.pseudo ? file : project.content.state(item))?.notText;
    draw(
      area,
      h(Code, {
        key: item.id,
        unshown: isBinary
          ? `${item.name} is a binary file, so there is no text to show.`
          : why
            ? `${item.pseudo ? item.name : disk(item)} is not opened. ${why}`
            : null,
        lines:
          isBinary || why || text === undefined
            ? undefined
            : highlight(
                text || ' ',
                item.pseudo ? languageOf(item.name, file?.syntax) : (of ?? languageOf(disk(item))),
              ),
      }),
    );
  };
