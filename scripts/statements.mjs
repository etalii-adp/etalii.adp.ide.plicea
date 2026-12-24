/* The imports and exports from a module a text holds, whole, whatever lines they take: where each stands, the word it
   starts with, what it takes (`{ a, b as c }`, `type { T }`, nothing for a module that is only run) and the module it
   names. One reader for the checks and the packages. The text is read from one quote or semicolon to the next, each
   part once, so that a long text takes no longer than its length. */
export function statementsIn(text) {
  const found = [];
  for (const part of text.matchAll(/(?<![^'";])([^'";]*)['"]([^'"\n]+)['"]/g)) {
    const word = /(?<![^\n])[ \t]*(import|export)\s/.exec(part[1]);
    if (!word) {
      continue;
    }
    const said = part[1].slice(word.index + word[0].length).trim();
    if (said && !/\sfrom$/.test(said)) {
      continue;
    }
    found.push({
      index: part.index + word.index,
      word: word[1],
      takes: said.slice(0, -'from'.length).trim(),
      module: part[2],
    });
  }
  return found;
}
/* whether a statement is of types alone */
export const ofTypes = statement => /^type\s/.test(statement.takes);
