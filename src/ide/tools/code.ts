/* Editor: plain text with light highlighting. It shows the stored form of an item, and the files of the File System
   view. */
import { h } from 'preact';
import { draw, escapeHtml } from '../../common/dom';
import { KINDS } from '../kinds';
import { binary, disk, fileOf, ownerOf, suffixOf } from '../model';
import { project } from '../storage';
import type { Item } from '../types';
import { Code } from './code.tsx';
import type { Tool } from './shared';

/* what a text is highlighted as: a query, C#, Python, TypeScript, or a file of settings such as a project file; without
   one, strings, numbers, keys and comments are marked as the .adp files need them */
export type Syntax = 'query' | 'csharp' | 'python' | 'typescript' | 'settings';

const words = (list: string, flags: string): RegExp => new RegExp(`(<span[^>]*>.*?</span>)|\\b(${list})\\b`, flags);
const WORDS: Partial<Record<Syntax, RegExp>> = {
  query: words(
    'select|from|where|group by|order by|left join|join|on|as|and|or|not|null|is|sum|max|count|desc|with|having|interval|limit|import|def|return',
    'gi',
  ),
  csharp: words(
    'using|namespace|public|private|internal|sealed|static|readonly|class|record|interface|async|await|var|new|return|if|else|foreach|for|in|is|not|null|true|false|throw|get|set|string|int|decimal|bool|void',
    'g',
  ),
  typescript: words(
    'import|export|from|default|const|let|var|function|return|if|else|for|of|in|while|new|throw|try|catch|finally|async|await|type|interface|extends|implements|class|declare|satisfies|as|typeof|void|null|undefined|true|false|string|number|boolean',
    'g',
  ),
  python: words(
    'import|from|def|class|return|if|elif|else|for|while|in|is|not|and|or|with|as|yield|assert|raise|try|except|pass|None|True|False',
    'g',
  ),
};
/* the comment a line ends with */
const COMMENT: Record<Syntax | 'plain', RegExp> = {
  plain: /^(.*?)((?:--|#|\/\/) .*|#$)$/,
  query: /^(.*?)((?:--|#|\/\/) .*|#$)$/,
  csharp: /^(|.*?\s)(\/\/.*)$/,
  typescript: /^(|.*?\s)(\/\/.*)$/,
  python: /^(|.*?\s)(#.*)$/,
  settings: /^(|.*?\s)(#.*)$/,
};

/* a text as highlighted lines: strings, numbers and comments, the keys of a .adp file, and the keywords of a query or a
   language */
export function highlight(source: string, syntax?: Syntax): string {
  const plain = !syntax || syntax === 'query';
  const keywords = syntax && WORDS[syntax];
  const marks = plain
    ? /(&quot;[^&]*?&quot;|'[^']*')|\b(\d+(?:\.\d+)?)\b|^(\s*-?\s*)([\w.@-]+)(:)(?=\s|$)/g
    : /(&quot;(?:(?!&quot;).)*&quot;|'[^']*')|(?<![\w.])(\d+(?:\.\d+)?)\b/g;
  return source
    .split('\n')
    .map(line => {
      const match = line.match(COMMENT[syntax ?? 'plain']);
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

/* what the bar of the editor calls a file, where that is not its extension in capitals */
const LANGUAGE: Record<string, string> = {
  cs: 'C#',
  py: 'Python',
  ts: 'TypeScript',
  tsx: 'TypeScript JSX',
  js: 'JavaScript',
  md: 'Markdown',
  csproj: 'MSBuild',
  env: 'Text',
  tag: 'Text',
  'python-version': 'Text',
};
/* what a text is highlighted as: by the name it has on disk, or else as the storage says of the file */
const syntaxOf = (item: Item, said = ''): Syntax | undefined => {
  const name = item.pseudo ? item.name : item.kind === 'code' || item.kind === 'notebook' ? '.sql' : disk(item);
  return name.endsWith('.sql')
    ? 'query'
    : name.endsWith('.cs')
      ? 'csharp'
      : name.endsWith('.py')
        ? 'python'
        : /\.(tsx?|js)$/.test(name)
          ? 'typescript'
          : said === 'settings'
            ? 'settings'
            : undefined;
};

export const codeTool: Tool = (area, item) => {
  const extension = item.pseudo
    ? item.name.split('.').pop() || 'adp'
    : item.file?.includes('.')
      ? (item.file.split('.').pop() ?? '')
      : suffixOf(item).replace(/^\./, '');
  const language = LANGUAGE[extension.toLowerCase()] ?? extension.toUpperCase();
  const isBinary = binary(item);
  /* a binary file has no text to ask for; of anything else the text may still be on its way */
  const file = item.pseudo && !isBinary ? project.content.file(ownerOf(item), fileOf(item)) : undefined;
  const text = isBinary ? '' : item.pseudo ? file?.text : project.content.text(item);
  draw(
    area,
    h(Code, {
      key: item.id,
      what: item.pseudo ? 'File' : KINDS[item.kind].label,
      language: isBinary ? 'Binary' : language,
      ignored: !!item.ignored,
      binary: isBinary ? item.name : null,
      lines: isBinary || text === undefined ? undefined : highlight(text || ' ', syntaxOf(item, file?.syntax)),
    }),
  );
};
