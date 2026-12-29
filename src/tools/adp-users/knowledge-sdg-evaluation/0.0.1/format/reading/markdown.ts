/* A Markdown document as blocks of plain text: its headings, paragraphs, list items, quotes and code, without the marks
   that only say how a word looks. */
import { type BlockKind, type Said, squash } from './source';

/* the marks within a line, and what is left of each */
const INLINE: ReadonlyArray<readonly [RegExp, string]> = [
  [/!\[([^\]]*)\]\([^)]*\)/g, '$1'],
  [/\[([^\][]+)\]\([^()]*\)/g, '$1'],
  [/<\/?[a-z][^>]*>/gi, ''],
  [/(\*\*|__|~~|`)(.+?)\1/g, '$2'],
  [/(^|[\s(])[*_](\S(?:[^*_]*[^\s*_])?)[*_](?=[\s.,;:!?)]|$)/g, '$1$2'],
  [/\\([\\`*_{}[\]()#+.!-])/g, '$1'],
];
const plain = (text: string): string => squash(INLINE.reduce((said, [mark, left]) => said.replace(mark, left), text));

const HEADINGS = ['h1', 'h2', 'h3', 'h4'] as const;
const FENCE = /^\s*(?:```|~~~)/;
const RULE = /^\s*(?:[-*_]\s*){3,}$/;
const ROW = /^\s*\|(.*)\|\s*$/;
const DIVIDER = /^[\s|:-]+$/;

/* the blocks as they are gathered, line by line */
class Gathered {
  readonly blocks: Said[] = [];
  private lines: string[] = [];
  private kind: BlockKind = 'p';
  private fenced = false;

  end(): void {
    const text = this.kind === 'pre' ? this.lines.join('\n').trim() : plain(this.lines.join(' '));
    if (text) {
      this.blocks.push({ kind: this.kind, text });
    }
    this.lines = [];
    this.kind = 'p';
  }
  private start(kind: BlockKind, line: string): void {
    this.end();
    this.kind = kind;
    this.lines.push(line);
  }
  private whole(kind: BlockKind, line: string): void {
    this.start(kind, line);
    this.end();
  }
  take(line: string): void {
    if (FENCE.test(line)) {
      this.end();
      this.fenced = !this.fenced;
      this.kind = this.fenced ? 'pre' : 'p';
      return;
    }
    if (this.fenced) {
      this.lines.push(line);
      return;
    }
    const under = /^\s*(=+|-+)\s*$/.exec(line)?.[1];
    if (under && this.lines.length && this.kind === 'p') {
      this.kind = under.startsWith('=') ? 'h1' : 'h2';
      this.end();
      return;
    }
    if (!line.trim() || RULE.test(line)) {
      this.end();
      return;
    }
    this.text(line);
  }
  /* a line that says something */
  private text(line: string): void {
    const heading = /^\s{0,3}(#{1,6})\s(.*)$/.exec(line);
    if (heading?.[1] && heading[2] !== undefined) {
      this.whole(HEADINGS[Math.min(4, heading[1].length) - 1] ?? 'h4', heading[2].trim().replace(/\s#+\s*$/, ''));
      return;
    }
    /* a numbered paragraph keeps its number, by which a law or a resolution is quoted */
    if (/^\s{0,3}\d+[.)]\s/.test(line)) {
      this.start('p', line);
      return;
    }
    const item = /^[-*+]\s(.*)$/.exec(line.trimStart());
    if (item?.[1] !== undefined) {
      this.start('li', item[1].trimStart().replace(/^\[[ xX]\]\s/, ''));
      return;
    }
    const quoted = /^\s*>\s?(.*)$/.exec(line);
    if (quoted?.[1] !== undefined) {
      if (this.kind !== 'quote') {
        this.end();
        this.kind = 'quote';
      }
      this.lines.push(quoted[1]);
      return;
    }
    const row = ROW.exec(line);
    if (row?.[1] !== undefined) {
      if (!DIVIDER.test(line)) {
        this.whole('p', row[1].split('|').map(squash).filter(Boolean).join(' · '));
      }
      return;
    }
    this.lines.push(line);
  }
}

/** The blocks of a Markdown text, without what comes before it as its metadata. */
export function readMarkdown(text: string): Said[] {
  const gathered = new Gathered();
  const body = text
    .replace(/^\uFEFF/, '')
    .replace(/^---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)\r?\n/, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  for (const line of body.split(/\r?\n/)) {
    gathered.take(line);
  }
  gathered.end();
  return gathered.blocks;
}
