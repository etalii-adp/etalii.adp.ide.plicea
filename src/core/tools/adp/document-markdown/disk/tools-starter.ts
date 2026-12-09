/* What a new Markdown document starts with: a heading of its name and a paragraph to type over. The name is written
   so that it shows as it is: a character that Markdown would read as more than itself is escaped (as markdownText of
   src/core/storage/text.ts does, which the form on disk does not import). */
const escaped = (name: string): string =>
  name
    .replace(/[\\`*_[\]|<>~]/g, character => '\\' + character)
    .replace(/^(\s*)(\d+)([.)])/, '$1$2\\$3')
    .replace(/^(\s*)([-+#=])/, '$1\\$2');

export const starter = (name: string): string => `# ${escaped(name)}\n\nStart writing here.`;
