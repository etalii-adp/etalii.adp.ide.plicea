/* The notes of a diagram whose document is the text of a file that other programs read, as a workflow of GitHub: each
   note is a line of comment at the end of the file, which those programs pass over, with the note as JSON in it. A line
   that holds no note stays as it is. */
import { type KeptNote, type NotesIn, isKeptNote } from './notes';

/* the note a line holds, where it holds one */
function noteIn(json: string): KeptNote | undefined {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return undefined;
  }
  return isKeptNote(value) ? value : undefined;
}

/** How a text keeps notes in comments that open and close in a way of its format, as `#` in YAML. */
export function notesInText(open: string, close = ''): NotesIn<string> {
  const [start, end] = [`${open} note: `, close && ` ${close}`];
  const isLine = (line: string): boolean => line.startsWith(start) && line.trimEnd().endsWith(end);
  const heldIn = (line: string): KeptNote | undefined =>
    isLine(line) ? noteIn(line.trimEnd().slice(start.length, end ? -end.length : undefined)) : undefined;
  return {
    of: text => text.split(/\r?\n/).flatMap(line => heldIn(line) ?? []),
    with: (text, notes) => {
      const eol = text.includes('\r\n') ? '\r\n' : '\n';
      const own = text.split(/\r?\n/).filter(line => !heldIn(line));
      /* two dashes would end a comment of XML and HTML, so no note is written with them */
      const lines = notes.map(note => `${start}${JSON.stringify(note).replace(/--/g, '-\\u002d')}${end}`);
      if (!lines.length) {
        return own.join(eol);
      }
      while (own.length && own.at(-1)?.trim() === '') {
        own.pop();
      }
      return [...own, ...lines, ''].join(eol);
    },
  };
}
