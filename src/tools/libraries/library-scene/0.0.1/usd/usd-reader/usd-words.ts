/* Goes over the words of a USD file. */
import { Failed, type UsdAsset, type UsdFinding, type UsdPath } from '../read';

/** Goes over the words of a USD file. */
export abstract class WordReader {
  at = 0;
  readonly findings: UsdFinding[] = [];
  private readonly lineStarts: number[] = [0];
  readonly text: string;
  constructor(text: string) {
    this.text = text;

    for (let index = text.indexOf('\n'); index >= 0; index = text.indexOf('\n', index + 1)) {
      this.lineStarts.push(index + 1);
    }
  }
  lineOf(offset: number): { line: number; column: number } {
    let low = 0;
    let high = this.lineStarts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if ((this.lineStarts[middle] ?? 0) <= offset) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }
    return { line: low + 1, column: offset - (this.lineStarts[low] ?? 0) + 1 };
  }
  found(severity: 'error' | 'warning', message: string, offset: number, prim?: string): void {
    if (this.findings.length < 200) {
      this.findings.push({ severity, message, ...this.lineOf(offset), ...(prim ? { prim } : {}) });
    }
  }
  /* past blanks and comments; with lines, past the ends of lines and ; too */
  skip(lines = true): void {
    const { text } = this;
    for (;;) {
      const char = text[this.at];
      if (char === ' ' || char === '\t' || char === '\r' || (lines && (char === '\n' || char === ';'))) {
        this.at++;
      } else if (char === '#') {
        const end = text.indexOf('\n', this.at);
        this.at = end < 0 ? text.length : end;
      } else {
        return;
      }
    }
  }
  get done(): boolean {
    return this.at >= this.text.length;
  }
  peek(): string {
    return this.text[this.at] ?? '';
  }
  take(char: string): boolean {
    if (this.text[this.at] === char) {
      this.at++;
      return true;
    }
    return false;
  }
  expect(char: string, where: string): void {
    this.skip();
    if (!this.take(char)) {
      throw new Failed(`"${char}" is missing ${where}`, this.at);
    }
  }
  /* a word: letters, digits, _ and, inside it, : and . as the names of properties and their types have them */
  word(): string {
    const { text } = this;
    const from = this.at;
    let at = from;
    if (/[A-Za-z_]/.test(text[at] ?? '')) {
      at++;
      while (at < text.length && /[A-Za-z0-9_:.]/.test(text[at] ?? '')) {
        at++;
      }
      while (at > from && (text[at - 1] === ':' || text[at - 1] === '.')) {
        at--;
      }
    }
    this.at = at;
    return text.slice(from, at);
  }
  peekWord(): string {
    const from = this.at;
    const word = this.word();
    this.at = from;
    return word;
  }
  string(): string {
    const { text } = this;
    const quote = text[this.at];
    if (quote !== '"' && quote !== "'") {
      throw new Failed('a text in quotes is expected', this.at);
    }
    const triple = text.startsWith(quote.repeat(3), this.at);
    const close = triple ? quote.repeat(3) : quote;
    let at = this.at + close.length;
    let said = '';
    for (;;) {
      if (at >= text.length || (!triple && text[at] === '\n')) {
        throw new Failed('a text is not closed', this.at);
      }
      if (text.startsWith(close, at)) {
        this.at = at + close.length;
        return said;
      }
      if (text[at] === '\\' && at + 1 < text.length) {
        const next = text[at + 1] ?? '';
        said += next === 'n' ? '\n' : next === 't' ? '\t' : next === 'r' ? '\r' : next;
        at += 2;
      } else {
        said += text[at];
        at++;
      }
    }
  }
  asset(): UsdAsset {
    const { text } = this;
    const close = text.startsWith('@@@', this.at) ? '@@@' : '@';
    const end = text.indexOf(close, this.at + close.length);
    if (end < 0 || (close === '@' && text.slice(this.at, end).includes('\n'))) {
      throw new Failed('the name of a file is not closed with @', this.at);
    }
    const asset = text.slice(this.at + close.length, end);
    this.at = end + close.length;
    if (text[this.at] === '<') {
      return { asset, prim: this.path().path };
    }
    return { asset };
  }
  path(): UsdPath {
    const end = this.text.indexOf('>', this.at);
    if (end < 0 || this.text.slice(this.at, end).includes('\n')) {
      throw new Failed('a path is not closed with >', this.at);
    }
    const path = this.text.slice(this.at + 1, end).trim();
    this.at = end + 1;
    return { path };
  }
  number(): number | undefined {
    const match = /^[+-]?(?:inf|nan|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(this.text.slice(this.at, this.at + 40));
    if (!match) {
      return undefined;
    }
    const said = match[0];
    /* a word that starts as inf or nan does, as info, is no number */
    if (/[a-z]$/.test(said) && /[A-Za-z0-9_:]/.test(this.text[this.at + said.length] ?? '')) {
      return undefined;
    }
    this.at += said.length;
    if (said.endsWith('inf')) {
      return said.startsWith('-') ? -Infinity : Infinity;
    }
    return said.endsWith('nan') ? Number.NaN : Number(said);
  }
  /* what may follow a file or a path in a list: the offset of a layer in parentheses, which is passed over */
  protected afterItem(): void {
    const from = this.at;
    this.skip(false);
    if (this.peek() === '(') {
      this.balanced('(', ')');
    } else {
      this.at = from;
    }
  }
  balanced(open: string, close: string): void {
    const from = this.at;
    let depth = 0;
    while (!this.done) {
      const char = this.peek();
      if (char === '"' || char === "'") {
        this.string();
        continue;
      }
      if (char === '#') {
        this.skip(false);
        continue;
      }
      this.at++;
      if (char === open) {
        depth++;
      } else if (char === close && --depth === 0) {
        return;
      }
    }
    throw new Failed(`"${open}" is not closed`, from);
  }
  protected skipFast(): void {
    const { text } = this;
    for (;;) {
      const code = text.charCodeAt(this.at);
      if (code === 32 || code === 10 || code === 13 || code === 9) {
        this.at++;
      } else if (code === 35) {
        this.skip();
      } else {
        return;
      }
    }
  }
}
