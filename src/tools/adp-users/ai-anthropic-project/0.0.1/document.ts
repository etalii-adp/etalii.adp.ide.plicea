/* A Claude project item, as its tool reads it: the text of its .claude-project.yaml file, as it is. The file says which
   Claude project it shows (project, its id) and what that project is called (name, as it was when it was chosen), and
   nothing else: the threads and conversations of the project are read from Anthropic, and kept in the program's data
   folder, never in the file. */
export type ClaudeProjectDocument = string;

/* what an item's file says: the project it shows, or none where none was chosen yet */
export interface ChosenProject {
  readonly id: string;
  readonly name: string;
}

/* the value of a key at the top of the file, without quotes and a comment after it */
function valueOf(text: string, key: string): string {
  const line = new RegExp(`^${key}:[ \\t]*(.*)$`, 'm').exec(text)?.[1] ?? '';
  const double = /^"(?:[^"\\]|\\.)*"/.exec(line)?.[0];
  if (double) {
    try {
      return String(JSON.parse(double));
    } catch {
      return double.slice(1, -1);
    }
  }
  const single = /^'((?:[^']|'')*)'/.exec(line)?.[1];
  return single?.replaceAll("''", "'") ?? line.replace(/(?:^|[ \t])#.*$/, '').trim();
}

/** The project an item's file names, or null where it names none. */
export function chosenOf(text: string): ChosenProject | null {
  const id = valueOf(text, 'project');
  if (!id) {
    return null;
  }
  return { id, name: valueOf(text, 'name') || id };
}

/* the words YAML reads as something else than a text: true, null and their like, in every version of it */
const NO_TEXT = /^(?:true|false|yes|no|on|off|y|n|null)$/i;
/* a value as YAML writes it on one line: plain where every reader of YAML reads the same text back, in quotes otherwise,
   as for a number, a date, and true */
const yamlValue = (value: string): string =>
  /^[A-Za-z_][\w .\-/]*$/.test(value) && value.trim() === value && !NO_TEXT.test(value) ? value : JSON.stringify(value);

/* a key's line set to a value, or added at the end where the file has none; an empty value takes the line away */
function withValue(text: string, key: string, value: string): string {
  const line = new RegExp(`^${key}:.*$`, 'm');
  if (!value) {
    return text.replace(new RegExp(`^${key}:.*\\n?`, 'm'), '');
  }
  const written = `${key}: ${yamlValue(value)}`;
  if (line.test(text)) {
    return text.replace(line, () => written);
  }
  return (text && !text.endsWith('\n') ? text + '\n' : text) + written + '\n';
}

/** The text of an item's file with another project chosen, every other line kept as it was; null chooses none. */
export function withChosen(text: string, chosen: ChosenProject | null): string {
  const project = withValue(text, 'project', chosen?.id ?? '');
  return withValue(project, 'name', chosen && chosen.name !== chosen.id ? chosen.name : '');
}
