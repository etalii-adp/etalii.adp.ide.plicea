/* An HTML document as blocks of plain text. It is read by its tags alone, the same in the program, where there is no
   page, as in the browser: nothing in it runs and nothing it names is loaded. */
import { type BlockKind, type Said, squash } from './source';

/* what holds no text a person reads */
const SILENT = new Set(['script', 'style', 'noscript', 'template', 'svg', 'nav', 'iframe', 'object', 'head', 'math']);
/* what stands on lines of its own, and what kind of block it is; one that is not here stays within its line */
const BLOCKS: Readonly<Record<string, BlockKind>> = {
  h1: 'h1',
  h2: 'h2',
  h3: 'h3',
  h4: 'h4',
  h5: 'h4',
  h6: 'h4',
  li: 'li',
  pre: 'pre',
  blockquote: 'quote',
};
const LINES = new Set(
  'p div section article main header footer aside table thead tbody tfoot tr ul ol dl dt dd figure figcaption body html form fieldset details summary address hr'.split(
    ' ',
  ),
);
const NAMED: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  copy: '©',
  reg: '®',
  trade: '™',
  euro: '€',
  pound: '£',
  deg: '°',
  middot: '·',
  bull: '•',
  times: '×',
  shy: '\u00ad',
  sect: '§',
  eacute: 'é',
  egrave: 'è',
  agrave: 'à',
  ccedil: 'ç',
  auml: 'ä',
  ouml: 'ö',
  uuml: 'ü',
  szlig: 'ß',
};
/* a letter by its number; the sign for an unknown one where there is no such letter */
const letter = (code: number): string => (code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\uFFFD');
const decoded = (text: string): string =>
  text.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z]{2,8}));/g, (whole, decimal, hex, name) => {
    if (typeof decimal === 'string') {
      return letter(Number(decimal));
    }
    if (typeof hex === 'string') {
      return letter(Number.parseInt(hex, 16));
    }
    return NAMED[String(name)] ?? String(whole);
  });

/* the tag that starts at a place, and where the text after it goes on; a quoted value may hold a > */
function tagAt(html: string, at: number): { name: string; closes: boolean; end: number } | undefined {
  const found = /^<(\/?)([a-zA-Z][^\s/>]{0,40})/.exec(html.slice(at, at + 50));
  if (!found?.[2]) {
    return undefined;
  }
  let end = at + found[0].length;
  let quote = '';
  for (; end < html.length; end++) {
    const now = html.charAt(end);
    if (quote) {
      quote = now === quote ? '' : quote;
    } else if (now === '"' || now === "'") {
      quote = now;
    } else if (now === '>') {
      break;
    }
  }
  return { name: found[2].toLowerCase(), closes: found[1] === '/', end: end + 1 };
}

/* the text and the blocks as they are gathered, with the blocks that are open at this place */
class Gathered {
  readonly blocks: Said[] = [];
  private run = '';
  private readonly open: Array<{ name: string; kind: BlockKind }> = [];

  say(text: string): void {
    this.run += decoded(text);
  }
  end(): void {
    const kind = this.open.at(-1)?.kind ?? 'p';
    const text = kind === 'pre' ? this.run.replace(/\r/g, '').trim() : squash(this.run);
    if (text) {
      this.blocks.push({ kind, text: text.replace(/ ·$/, '') });
    }
    this.run = '';
  }
  tag(name: string, closes: boolean): void {
    if (name === 'br') {
      this.run += ' ';
      return;
    }
    if (name === 'td' || name === 'th') {
      /* the cells of a row are one line */
      this.run += closes && this.run.trim() ? ' · ' : '';
      return;
    }
    const kind = BLOCKS[name];
    if (!kind && !LINES.has(name)) {
      return;
    }
    this.end();
    if (!closes) {
      const around = this.open.at(-1)?.kind;
      /* a paragraph in a list item or a quote is still of it */
      this.open.push({ name, kind: kind ?? (around === 'li' || around === 'quote' ? around : 'p') });
      if (name === 'hr') {
        this.open.pop();
      }
      return;
    }
    const at = this.open.map(one => one.name).lastIndexOf(name);
    if (at >= 0) {
      this.open.length = at;
    }
  }
}

/** The blocks of an HTML text: what a reader sees of it, without scripts, styles and navigation. */
export function readHtml(html: string): Said[] {
  const gathered = new Gathered();
  let at = 0;
  while (at < html.length) {
    const next = html.indexOf('<', at);
    if (next < 0) {
      gathered.say(html.slice(at));
      break;
    }
    gathered.say(html.slice(at, next));
    if (html.startsWith('<!--', next)) {
      const end = html.indexOf('-->', next + 4);
      at = end < 0 ? html.length : end + 3;
      continue;
    }
    if (html.startsWith('<!', next) || html.startsWith('<?', next)) {
      const end = html.indexOf('>', next);
      at = end < 0 ? html.length : end + 1;
      continue;
    }
    const tag = tagAt(html, next);
    if (!tag) {
      gathered.say('<');
      at = next + 1;
      continue;
    }
    at = tag.end;
    if (SILENT.has(tag.name)) {
      if (!tag.closes && html.charAt(at - 2) !== '/') {
        const close = html.slice(at).search(new RegExp(`</${tag.name}\\s*>`, 'i'));
        at = close < 0 ? html.length : html.indexOf('>', at + close) + 1;
      }
      continue;
    }
    gathered.tag(tag.name, tag.closes);
  }
  gathered.end();
  return gathered.blocks;
}
