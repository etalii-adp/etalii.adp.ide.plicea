/* What a new prompt queue starts with (etalii.adp spec 111, the file's contract, section 1): the envelope that says
   what the file is, a heading of its name, the legend for the agents and people who read the file elsewhere, and the
   empty list. The name is written so that it shows as it is: a character that Markdown would read as more than itself
   is escaped, as the Markdown document's starter does. Like that starter it has no final line ending: the file
   that is made of it gets one. */
export const ENVELOPE = '<!-- ded: 0.2 designer: etalii/prompt-queue -->';
export const LEGEND =
  '<!-- Each item under Prompts is one prompt to give an AI: [ ] prepared, [ ] with (processing) after its type being processed, [x] processed. Its type is the bold text after the box, its prompt the lines indented under it. Leave line 1 as it is. -->';

const escaped = (name: string): string =>
  name
    .replace(/[\\`*_[\]|<>~]/g, character => '\\' + character)
    .replace(/^(\s*)(\d+)([.)])/, '$1$2\\$3')
    .replace(/^(\s*)([-+#=])/, '$1\\$2');

export const newExampleFile = (name: string): string => `${ENVELOPE}\n# ${escaped(name)}\n\n${LEGEND}\n\n## Prompts`;

/* what a new one starts with where the agent adds it: the empty list either way */
export const newEmptyFile = newExampleFile;
