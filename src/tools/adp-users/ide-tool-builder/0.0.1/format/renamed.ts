/* The code of a tool made into that of another, or of another version: what it imports of Plicea by the way from where it
   was is imported by the way from where it is now, and what names the tool names the new one. */
import type { Texts } from './work';

/** A tool by where its code is: its id, its version, what the names of its agent functions begin with, and its folder in Plicea's sources. */
export interface Placed {
  readonly tool: string;
  readonly version: string;
  readonly short: string;
  readonly folder: string;
}
export interface Renamed {
  readonly files: Texts;
  /** the places that still name the tool it was made of, as file:line, for who goes on with it to look at */
  readonly mentions: readonly string[];
}

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

/* the path that is meant by one from a folder, and the way from a folder to a path */
function reached(from: string, named: string): string {
  const parts = from.split('/');
  for (const part of named.split('/')) {
    if (part === '..') {
      parts.pop();
    } else if (part !== '.') {
      parts.push(part);
    }
  }
  return parts.join('/');
}
function wayTo(from: string, path: string): string {
  const [here, there] = [from.split('/'), path.split('/')];
  let same = 0;
  while (same < here.length && here[same] === there[same]) {
    same++;
  }
  const up = here.length - same;
  return `${up ? '../'.repeat(up) : './/'}${there.slice(same).join('/')}`;
}

const IMPORT = /(\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)(['"])(\.[^'"\n]*)\2/g;

/** The files of a tool as those of another tool or version. */
export function renamed(files: Texts, from: Placed, to: Placed): Renamed {
  const own = `${from.folder}/`;
  const moved = from.folder !== to.folder;
  const type = new RegExp(String.raw`\badp/${escaped(from.tool)}(?![\w-])(?:@\d+\.\d+\.\d+)?`, 'g');
  const plainType = `adp/${from.tool}`;
  const short = new RegExp(String.raw`\b(name|family): '${escaped(from.short)}'`, 'g');
  const kind = new RegExp(String.raw`\bkind: '${escaped(from.tool)}'`, 'g');
  const mention = new RegExp(String.raw`(?<![\w-])(?:${escaped(from.tool)}|'${escaped(from.short)}')(?![\w-])`);
  const isOther = from.tool !== to.tool;
  const mentions: string[] = [];
  const made = Object.entries(files).map(([path, text]): [string, string] => {
    const folder = (at: string): string => `${at}/${path}`.slice(0, `${at}/${path}`.lastIndexOf('/'));
    const code = /\.tsx?$/.test(path);
    let now = text;
    if (code && moved) {
      now = now.replace(IMPORT, (whole, start: string, quote: string, named: string) => {
        const target = reached(folder(from.folder), named);
        return target.startsWith(own) ? whole : `${start}${quote}${wayTo(folder(to.folder), target)}${quote}`;
      });
    }
    now = now.replace(type, found => (found === plainType ? `adp/${to.tool}` : `adp/${to.tool}@${to.version}`));
    if (isOther && /^service\/(?:collaborate|agent|calls)\//.test(path)) {
      now = now.replace(short, `$1: '${to.short}'`).replace(kind, `kind: '${to.tool}'`);
    }
    if (isOther) {
      now.split('\n').forEach((line, at) => {
        if (mention.test(line)) {
          mentions.push(`${path}:${at + 1}`);
        }
      });
    }
    return [path, now];
  });
  return { files: Object.fromEntries(made), mentions };
}
