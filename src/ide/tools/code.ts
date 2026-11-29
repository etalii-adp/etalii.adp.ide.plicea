/* Editor: plain text with light highlighting. It shows the stored form of an item, and the files of the File System view. */
import { h } from 'preact';
import { draw, esc } from '../../common/dom';
import { K } from '../kinds';
import { binary, disk, fileOf, ownerOf, suffixOf } from '../model';
import { project } from '../storage';
import type { Item } from '../types';
import { Code } from './code.tsx';
import type { Tool } from './shared';

/* what a text is highlighted as: a query, C#, Python, TypeScript, or a file of settings such as a project file; without one, strings, numbers, keys and comments are marked as the .adp files need them */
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

/* a text as highlighted lines: strings, numbers and comments, the keys of a .adp file, and the keywords of a query or a language */
export function hl(src: string, syntax?: Syntax): string {
  const plain = !syntax || syntax === 'query';
  const keywords = syntax && WORDS[syntax];
  const marks = plain
    ? /(&quot;[^&]*?&quot;|'[^']*')|\b(\d+(?:\.\d+)?)\b|^(\s*-?\s*)([\w.@-]+)(:)(?=\s|$)/g
    : /(&quot;(?:(?!&quot;).)*&quot;|'[^']*')|(?<![\w.])(\d+(?:\.\d+)?)\b/g;
  return src
    .split('\n')
    .map(l => {
      const m = l.match(COMMENT[syntax ?? 'plain']);
      const com = m ? m[2] : '';
      let code = esc(m ? m[1] : l).replace(
        marks,
        (_all, s?: string, nu?: string, lead?: string, key?: string, col?: string) =>
          s
            ? `<span class="s">${s}</span>`
            : nu
              ? `<span class="nu">${nu}</span>`
              : `${lead}<span class="ky">${key}</span>${col}`,
      );
      if (keywords)
        code = code.replace(
          keywords,
          (_all, span?: string, word?: string) => span || `<span class="kw">${word}</span>`,
        );
      return `<div>${code}${com ? `<span class="cm">${esc(com)}</span>` : ''}</div>`;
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
const syntaxOf = (x: Item, said = ''): Syntax | undefined => {
  const name = x.pseudo ? x.name : x.kind === 'code' || x.kind === 'notebook' ? '.sql' : disk(x);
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

export const rCode: Tool = (d, x) => {
  const ext = x.pseudo
    ? x.name.split('.').pop() || 'adp'
    : x.file?.includes('.')
      ? (x.file.split('.').pop() ?? '')
      : suffixOf(x).replace(/^\./, '');
  const lang = LANGUAGE[ext.toLowerCase()] ?? ext.toUpperCase();
  const bin = binary(x);
  /* a binary file has no text to ask for; of anything else the text may still be on its way */
  const file = x.pseudo && !bin ? project.content.file(ownerOf(x), fileOf(x)) : undefined;
  const text = bin ? '' : x.pseudo ? file?.text : project.content.text(x);
  draw(
    d,
    h(Code, {
      key: x.id,
      what: x.pseudo ? 'File' : K[x.kind].label,
      language: bin ? 'Binary' : lang,
      ignored: !!x.ignored,
      binary: bin ? x.name : null,
      lines: bin || text === undefined ? undefined : hl(text || ' ', syntaxOf(x, file?.syntax)),
    }),
  );
};
