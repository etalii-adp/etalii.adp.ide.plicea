/* What git ignores, and the line of the project's .gitignore that says so of one file (FR-028; contracts/
   storage-contract.md, `SetIgnored`). git itself says what it ignores: `status --ignored=matching` names a file by its
   path, and a folder it ignores as a whole once, with a / at its end. "Add to .gitignore" writes one line that names
   one file or one folder of the project and nothing else, and "Remove from .gitignore" takes such a line out again: a
   line that names more than that is somebody's own, and is changed by hand. */

/* Reads what `status --porcelain=v2 -z --ignored=matching` says is ignored. An entry of a file that has another name
   is followed by where it was, which is no entry, whatever it reads as. */
export function parseIgnored(out: string): string[] {
  const ignored: string[] = [];
  const parts = out.split('\0');
  for (let at = 0; at < parts.length; at++) {
    if (parts[at].startsWith('! ')) ignored.push(parts[at].slice(2));
    else if (parts[at].startsWith('2 ')) at++;
  }
  return ignored;
}

/* whether git ignores a path, by what it said it ignores: the path itself, or a folder it is in */
export const ignoredIn = (ignored: readonly string[], path: string): boolean =>
  ignored.some(entry => entry === path || (entry.endsWith('/') && (path + '/').startsWith(entry)));

/* The line that names one file or folder by its path from the folder the .gitignore is in. It starts with a /, so that
   it names that place and no file of the same name elsewhere, and what git would read as a pattern is written so that
   it is a name: `*`, `?`, `[` and `\`, and a space at the end. */
export function lineOf(path: string, folder: boolean): string {
  const literal = path.replace(/[\\*?[]/g, found => '\\' + found).replace(/ $/, '\\ ');
  return '/' + literal + (folder ? '/' : '');
}

/* how the lines of a text end: as its first line does, and with a line feed in a text with no line */
const endOf = (text: string): string => (/\r\n/.test(text) ? '\r\n' : '\n');

/* a .gitignore with one more line, which comes after a last line that was not ended */
export function added(text: string, line: string): string {
  const end = endOf(text);
  return text + (text && !/\n$/.test(text) ? end : '') + line + end;
}

/* a .gitignore without the lines that name a path alone, as a file or as a folder; null where no line does */
export function removed(text: string, path: string): string | null {
  const names = new Set([lineOf(path, false), lineOf(path, true)]);
  const lines = text.split('\n');
  const kept = lines.filter(line => !names.has(line.replace(/\r$/, '')));
  return kept.length === lines.length ? null : kept.join('\n');
}
