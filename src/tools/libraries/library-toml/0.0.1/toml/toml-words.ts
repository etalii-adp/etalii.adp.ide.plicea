/* Goes over the lines and words of a TOML file. */
import {
  BARE,
  ESCAPES,
  type TomlFault,
  type TomlHeader,
  type TomlNode,
  TomlStop,
  lineStartOf,
  nodeAt,
} from './toml-shared';

/** Goes over the lines and words of a TOML file. */
export abstract class WordReader {
  protected at = 0;
  protected readonly text: string;
  readonly root = nodeAt(0);
  readonly headers: TomlHeader[] = [];
  readonly faults: TomlFault[] = [];
  protected table: TomlNode = this.root;
  protected path: readonly string[] = [];
  constructor(text: string) {
    this.text = text;
  }
  /* each header with the part of the text up to the next one */
  protected sections(): TomlHeader[] {
    return this.headers.map((one, index) => {
      const next = this.headers[index + 1];
      const section = { start: one.span.start, end: next ? lineStartOf(this.text, next.span.start) : this.text.length };
      return Object.assign(one, { section });
    });
  }
  /* spaces and tabs */
  protected blank(): void {
    while (this.text[this.at] === ' ' || this.text[this.at] === '\t') {
      this.at++;
    }
  }
  /* white space, line ends and comments, as they may stand in a list */
  protected loose(): void {
    for (;;) {
      while (this.at < this.text.length && /\s/.test(this.text.charAt(this.at))) {
        this.at++;
      }
      if (this.text[this.at] !== '#') {
        return;
      }
      this.comment();
    }
  }
  private comment(): void {
    while (this.at < this.text.length && this.text[this.at] !== '\n') {
      this.at++;
    }
  }
  protected lineEnd(): void {
    this.blank();
    if (this.text[this.at] === '#') {
      this.comment();
    }
    if (this.text[this.at] === '\r') {
      this.at++;
    }
    if (this.at < this.text.length && this.text[this.at] !== '\n') {
      throw new TomlStop('Nothing but a comment may follow on this line.', this.at);
    }
    this.at++;
  }
  protected headed(): void {
    const start = this.at;
    this.at++;
    const listed = this.text[this.at] === '[';
    if (listed) {
      this.at++;
    }
    const keys = this.keys();
    this.blank();
    if (!this.text.startsWith(listed ? ']]' : ']', this.at)) {
      throw new TomlStop(`The header is not closed with ${listed ? ']]' : ']'}.`, this.at);
    }
    this.at += listed ? 2 : 1;
    const path = keys.map(one => one.name);
    const span = { start, end: this.at };
    const header: TomlHeader = { path, listed, span, section: span };
    this.headers.push(header);
    this.path = path;
    /* what follows a header that is refused is read under a table of its own, so that one fault is said once */
    this.table = nodeAt(start);
    let node = this.root;
    for (const [index, key] of keys.entries()) {
      const last = index === keys.length - 1;
      const child: TomlNode = node.children.get(key.name) ?? nodeAt(key.offset);
      if (child.value) {
        throw new TomlStop(`${path.slice(0, index + 1).join('.')} has a value already, so it is no table.`, start);
      }
      node.children.set(key.name, child);
      if (last && listed) {
        if (child.header ?? (child.children.size && !child.tables)) {
          throw new TomlStop(`${path.join('.')} is a table already, so it is no list of tables.`, start);
        }
        const one = nodeAt(start);
        one.header = header;
        (child.tables ??= []).push(one);
        node = one;
      } else if (last) {
        if (child.header ?? child.tables ?? child.entries.length) {
          throw new TomlStop(`The table ${path.join('.')} is there twice.`, start);
        }
        child.header = header;
        node = child;
      } else {
        node = child.tables?.at(-1) ?? child;
      }
    }
    this.table = node;
  }
  protected keys(): Array<{ readonly name: string; readonly offset: number }> {
    const found: Array<{ name: string; offset: number }> = [];
    for (;;) {
      this.blank();
      const offset = this.at;
      const next = this.text[this.at];
      let name = '';
      if (next === '"' || next === "'") {
        name = this.quoted();
      } else {
        while (this.at < this.text.length && BARE.test(this.text.charAt(this.at))) {
          name += this.text.charAt(this.at++);
        }
        if (!name) {
          throw new TomlStop('A key is expected here.', offset);
        }
      }
      found.push({ name, offset });
      this.blank();
      if (this.text[this.at] !== '.') {
        return found;
      }
      this.at++;
    }
  }
  /* a text in one pair of quotes: with escapes in double quotes, as it is in single ones */
  protected quoted(): string {
    const start = this.at;
    const quote = this.text.charAt(this.at++);
    let value = '';
    for (;;) {
      const next = this.text[this.at];
      if (next === undefined || next === '\n') {
        throw new TomlStop('The text is not closed on its line.', start);
      }
      this.at++;
      if (next === quote) {
        return value;
      }
      value += next === '\\' && quote === '"' ? this.escape() : next;
    }
  }
  private escape(): string {
    const at = this.at - 1;
    const next = this.text.charAt(this.at++);
    if (next === 'u' || next === 'U') {
      const length = next === 'u' ? 4 : 8;
      const digits = this.text.slice(this.at, this.at + length);
      const code = Number.parseInt(digits, 16);
      if (!/^[0-9A-Fa-f]+$/.test(digits) || digits.length !== length || code > 0x10ffff) {
        throw new TomlStop(`\\${next}${digits} is no character.`, at);
      }
      this.at += length;
      return String.fromCodePoint(code);
    }
    const plain = ESCAPES[next];
    if (plain === undefined) {
      throw new TomlStop(`\\${next} is no escape of TOML; a path is easiest in single quotes.`, at);
    }
    return plain;
  }
  /* a text over several lines, in three quotes */
  protected long(triple: string): string {
    const start = this.at;
    this.at += 3;
    if (this.text.startsWith('\r\n', this.at)) {
      this.at += 2;
    } else if (this.text[this.at] === '\n') {
      this.at++;
    }
    let value = '';
    for (;;) {
      if (this.at >= this.text.length) {
        throw new TomlStop(`The text is not closed with ${triple}.`, start);
      }
      if (this.text.startsWith(triple, this.at)) {
        this.at += 3;
        /* up to two quotes may stand before the closing ones */
        for (let more = 0; more < 2 && this.text[this.at] === triple[0]; more++) {
          value += triple.charAt(0);
          this.at++;
        }
        return value;
      }
      const next = this.text.charAt(this.at++);
      if (next !== '\\' || triple === "'''") {
        value += next;
      } else if (/^[ \t]*\r?\n/.test(this.text.slice(this.at, this.at + 200))) {
        /* a backslash at the end of a line joins the next one that holds something */
        while (/\s/.test(this.text.charAt(this.at))) {
          this.at++;
        }
      } else {
        value += this.escape();
      }
    }
  }
}
