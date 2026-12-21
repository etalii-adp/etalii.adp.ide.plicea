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
  const said = new RegExp(`^${key}:[ \\t]*(.*?)[ \\t]*(#.*)?$`, 'm').exec(text)?.[1] ?? '';
  return said.replace(/^(['"])(.*)\1$/, '$2');
}

/** The project an item's file names, or null where it names none. */
export function chosenOf(text: string): ChosenProject | null {
  const id = valueOf(text, 'project');
  if (!id) {
    return null;
  }
  return { id, name: valueOf(text, 'name') || id };
}

/* a value as YAML writes it on one line: plain where that reads back the same, quoted otherwise */
const yamlValue = (value: string): string =>
  /^[A-Za-z0-9_][A-Za-z0-9_ .\-/]*$/.test(value) && value.trim() === value ? value : JSON.stringify(value);

/* a key's line set to a value, or added at the end where the file has none; an empty value takes the line away */
function withValue(text: string, key: string, value: string): string {
  const line = new RegExp(`^${key}:.*$`, 'm');
  if (!value) {
    return text.replace(new RegExp(`^${key}:.*\\n?`, 'm'), '');
  }
  const written = `${key}: ${yamlValue(value)}`;
  if (line.test(text)) {
    return text.replace(line, written);
  }
  return (text && !text.endsWith('\n') ? text + '\n' : text) + written + '\n';
}

/** The text of an item's file with another project chosen, every other line kept as it was; null chooses none. */
export function withChosen(text: string, chosen: ChosenProject | null): string {
  const project = withValue(text, 'project', chosen?.id ?? '');
  return withValue(project, 'name', chosen && chosen.name !== chosen.id ? chosen.name : '');
}
