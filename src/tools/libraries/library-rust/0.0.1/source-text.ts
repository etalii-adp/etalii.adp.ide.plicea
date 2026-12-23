/* What the readers of Rust source share (the tests, and the types the project structure shows): the text without what
   is no code to read. */

/* what holds no code: comments, which nest, texts, raw ones among them, and characters, which a lifetime is not */
const RAW = /^(?:br|cr|r)(#*)"/;
const CHARACTER = /^b?'(?:\\(?:x[0-9A-Fa-f]{2}|u\{[0-9A-Fa-f_]+\}|[^xu])|[^'\\\n])'/u;
/* where a comment, a text or a character that starts at an offset ends; the offset itself where none starts there */
function pastText(text: string, at: number): number {
  if (text.startsWith('//', at)) {
    const end = text.indexOf('\n', at);
    return end < 0 ? text.length : end;
  }
  if (text.startsWith('/*', at)) {
    let depth = 1;
    let next = at + 2;
    while (next < text.length && depth) {
      const opens = text.startsWith('/*', next);
      const closes = text.startsWith('*/', next);
      depth += opens ? 1 : closes ? -1 : 0;
      next += opens || closes ? 2 : 1;
    }
    return next;
  }
  const near = text.slice(at, at + 40);
  const inWord = at > 0 && /\w/.test(text.charAt(at - 1));
  const raw = inWord ? null : RAW.exec(near);
  if (raw) {
    const close = `"${raw[1] ?? ''}`;
    const end = text.indexOf(close, at + raw[0].length);
    return end < 0 ? text.length : end + close.length;
  }
  if (text[at] === '"') {
    let next = at + 1;
    while (next < text.length && text[next] !== '"') {
      next += text[next] === '\\' ? 2 : 1;
    }
    return next + 1;
  }
  return at + (CHARACTER.exec(near)?.[0].length ?? 0);
}
/* the text with those blanked to spaces of their length, so that places and lines stay */
export function blanked(text: string): string {
  let code = '';
  for (let at = 0; at < text.length;) {
    const past = Math.min(pastText(text, at), text.length);
    if (past > at) {
      code += text.slice(at, past).replace(/[^\n]/g, ' ');
      at = past;
    } else {
      code += text.charAt(at++);
    }
  }
  return code;
}
