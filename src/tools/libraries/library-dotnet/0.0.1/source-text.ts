/* What the readers of C# source share (the xUnit tests, the types): the text without what is no code to read, and the
   line a place is on. */

/* a comment, a string or a character, which is no code to read, replaced by spaces of its length so that places stay */
export function blanked(text: string): string {
  return text.replace(
    /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"""[\s\S]*?"""|@"(?:[^"]|"")*"|\$?"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)'/g,
    found =>
      found.startsWith('"') || found.startsWith('$"') || found.startsWith('@"')
        ? '"' + ' '.repeat(Math.max(0, found.length - 2)) + '"'
        : found.replace(/[^\n]/g, ' '),
  );
}
export const lineAt = (text: string, offset: number): number => text.slice(0, offset).split('\n').length;
