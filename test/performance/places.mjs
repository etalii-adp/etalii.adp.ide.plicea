/* Where in the sources of Plicea a place of a built script is, from the source maps the build writes beside it. */
import { existsSync, readFileSync } from 'node:fs';
import { SourceMap } from 'node:module';
import { join } from 'node:path';

/** answers a function that says a script of a long frame as `src/…/file.ts:line (function)`, for a build that is served */
export function placesOf(root, address) {
  const scripts = new Map();
  const read = path => {
    const file = join(root, path);
    if (!existsSync(file) || !existsSync(`${file}.map`)) {
      return undefined;
    }
    const lines = readFileSync(file, 'utf8').split('\n');
    return { lines, map: new SourceMap(JSON.parse(readFileSync(`${file}.map`, 'utf8'))) };
  };
  return ({ url, name, at }) => {
    if (!url?.startsWith(address)) {
      return name || 'the browser';
    }
    const path = decodeURIComponent(new URL(url).pathname);
    if (!scripts.has(path)) {
      scripts.set(path, read(path));
    }
    const script = scripts.get(path);
    if (!script || at < 0) {
      return `${path.slice(1)}${name ? ` (${name})` : ''}`;
    }
    let line = 0;
    let column = at;
    while (line < script.lines.length - 1 && column > script.lines[line].length) {
      column -= script.lines[line].length + 1;
      line++;
    }
    const { originalSource, originalLine } = script.map.findEntry(line, column);
    if (!originalSource) {
      return path.slice(1);
    }
    return `${originalSource.replace(/^(\.\.\/)+/, '')}:${originalLine + 1}${name ? ` (${name})` : ''}`;
  };
}
