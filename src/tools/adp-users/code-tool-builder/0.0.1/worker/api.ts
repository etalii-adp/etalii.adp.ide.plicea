/* What an agent reads to write a tool: the guide (docs/writing-a-tool.md), Plicea's own sources, and what of them the
   code of a tool can take, found by words. */
import { quoted } from '../format/literal';
import type { KnownTool } from '../format/work';
import { type Plicea, faceOf, lentName, toolAt } from './plicea';

const ME = 'code-tool-builder';
const FACES = ['public.ts', 'client/public.ts', 'service/public.ts', 'disk/public.ts'];
/* how much of what was found is said, so that an agent reads it whole */
const MOST_FOUND = 14;
const MOST_LINES = 400;
const MOST_LISTED = 300;

/** A part of the guide by the words of its heading, or what parts there are. */
export function guide(known: Plicea, topic = ''): string {
  const text = known.files[`${known.tools.get(ME) ?? ''}/docs/writing-a-tool.md`] ?? '';
  const parts = text.split(/\n(?=## )/);
  const [start = '', ...topics] = parts;
  const headings = topics.map(one => (one.split('\n')[0] ?? '').slice(3));
  const list = `The parts of this guide, each with guide(topic):\n${headings.map(one => `- ${one}`).join('\n')}`;
  if (!topic.trim()) {
    return `${start.trim()}\n\n${list}`;
  }
  const words = topic.toLowerCase().match(/[a-z]+/g) ?? [];
  const score = (heading: string): number => words.filter(word => heading.toLowerCase().includes(word)).length;
  const best = headings.reduce((most, heading, at) => (score(heading) > score(headings[most] ?? '') ? at : most), 0);
  return score(headings[best] ?? '') ? (topics[best] ?? '').trim() : `The guide has no part on ${topic}.\n\n${list}`;
}

/** What the names of the agent functions of a tool begin with, as its agent.ts says, or its tool.ts where it is of no
    kind. */
export const saysOf = (known: Plicea, folder: string): string | undefined =>
  /^ {2}name: '(\w+)'/m.exec(known.files[`${folder}/service/agent/agent.ts`] ?? '')?.[1] ??
  /\bsays: '(\w+)'/.exec(known.files[`${folder}/tool.ts`] ?? '')?.[1];

/** The tools Plicea comes with, each with what it offers other tools. */
export function toolsOf(known: Plicea): KnownTool[] {
  return [...known.tools]
    .map(([tool, folder]) => {
      const kind = /\bexport const kind = \{/.test(known.files[`${folder}/tool.ts`] ?? '');
      const says = saysOf(known, folder);
      return {
        tool,
        folder,
        ...(kind ? { kind } : {}),
        ...(says === undefined ? {} : { says }),
        version: folder.slice(folder.lastIndexOf('/') + 1),
        about:
          /\babout:\s*(?:'((?:[^'\\]|\\.)*)'|"([^"]*)")/
            .exec(known.files[`${folder}/tool.ts`] ?? '')
            ?.slice(1)
            .find(Boolean) ?? '',
        faces: FACES.filter(face => `${folder}/${face}` in known.files),
      };
    })
    .sort((one, other) => (one.tool < other.tool ? -1 : 1));
}

/** What a folder of Plicea's sources holds: its folders and its files. */
export function listed(known: Plicea, folder: string): string {
  const at = folder.split('/').filter(Boolean).join('/');
  const under = at ? `${at}/` : '';
  const names = new Set<string>();
  for (const path of Object.keys(known.files)) {
    if (path.startsWith(under)) {
      const [name = '', deeper] = path.slice(under.length).split('/');
      names.add(deeper === undefined ? name : `${name}/`);
    }
  }
  if (!names.size) {
    throw new Error(`Plicea's sources have no folder ${at}. They begin at src/core, src/tools and docs.`);
  }
  const all = [...names];
  return `${at || 'The root'} holds:\n${all.slice(0, MOST_LISTED).join('\n')}${all.length > MOST_LISTED ? `\nand ${all.length - MOST_LISTED} more` : ''}`;
}

/** A file of Plicea's sources, or some lines of it. */
export function readOf(known: Plicea, path: string, from = 1, count = MOST_LINES): string {
  const at = path.replace(/^\/+/, '');
  const text = known.files[at] ?? known.files[`${at}.ts`] ?? known.files[`${at}.tsx`];
  if (text === undefined) {
    throw new Error(
      `Plicea's sources have no file ${at}. Look for it with tool_builder_list_sources or tool_builder_find_api.`,
    );
  }
  const lines = text.split('\n');
  const shown = lines.slice(from - 1, from - 1 + Math.min(count, MOST_LINES));
  const last = from - 1 + shown.length;
  return `${at}, lines ${from} to ${last} of ${lines.length}:\n${shown.join('\n')}${last < lines.length ? `\n(more from line ${last + 1})` : ''}`;
}

interface Offered {
  readonly name: string;
  readonly path: string;
  readonly line: number;
  readonly comment: string;
  readonly text: string;
  readonly types: boolean;
}
const EXPORT = /^export (?:declare )?(?:async )?(const|function|interface|type|class|let) ([A-Za-z_$][\w$]*)/;

/* the comment that stands before a line, as far as it is one comment */
function commentBefore(lines: readonly string[], at: number): string {
  if (!lines[at - 1]?.trimEnd().endsWith('*/')) {
    return '';
  }
  let from = at - 1;
  while (from > 0 && !lines[from]?.trimStart().startsWith('/*')) {
    from--;
  }
  return lines
    .slice(from, at)
    .join(' ')
    .replace(/\/\*+|\*\//g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
/* what a declaration says, without what a function does */
function declared(lines: readonly string[], at: number, kind: string): string {
  const most = kind === 'interface' || kind === 'type' ? 45 : 14;
  const taken: string[] = [];
  for (const line of lines.slice(at, at + most)) {
    taken.push(line);
    const end = line.trimEnd();
    const over =
      kind === 'function' ? end.endsWith('{') : /^[})]/.test(end) || (/^\S/.test(end) && /(?:;|=>|=> \{)$/.test(end));
    if (over) {
      break;
    }
  }
  return taken.join('\n');
}
const index = new WeakMap<Plicea, readonly Offered[]>();
function offeredBy(known: Plicea): readonly Offered[] {
  let made = index.get(known);
  if (!made) {
    made = Object.entries(known.files).flatMap(([path, text]) => {
      if (!/^src\/.*\.tsx?$/.test(path)) {
        return [];
      }
      const lines = text.split('\n');
      return lines.flatMap((line, at): Offered[] => {
        const [, kind = '', name = ''] = EXPORT.exec(line) ?? [];
        return name
          ? [
              {
                name,
                path,
                line: at + 1,
                comment: commentBefore(lines, at),
                text: declared(lines, at, kind),
                types: kind === 'interface' || kind === 'type',
              },
            ]
          : [];
      });
    });
    index.set(known, made);
  }
  return made;
}

/* where the code of a tool can take a file: the pages, the service, or for its types alone */
function takenBy(known: Plicea, path: string): readonly string[] {
  const tool = toolAt(path);
  const name = lentName(path);
  if (tool && !known.held.has(name)) {
    const face = faceOf(path);
    return face === 'public.ts' || face === 'disk/public.ts'
      ? ['pages', 'service']
      : face === 'client/public.ts'
        ? ['pages']
        : face === 'service/public.ts'
          ? ['service']
          : [];
  }
  return [...(known.lent.client.has(name) ? ['pages'] : []), ...(known.lent.service.has(name) ? ['service'] : [])];
}

/** What of Plicea and of its tools the words are about, that the code of a tool can take. */
export function found(known: Plicea, words: string, tool = ''): string {
  const asked = [...new Set(words.toLowerCase().match(/[a-z0-9_$]+/g) ?? [])];
  if (!asked.length) {
    throw new Error('Say in words, letters or names what to look for, as "tabs" or "yamlForm".');
  }
  const scored = offeredBy(known).flatMap(one => {
    const by = takenBy(known, one.path);
    if ((!by.length && !one.types) || (tool && toolAt(one.path) !== tool)) {
      return [];
    }
    const [name, comment, path] = [one.name.toLowerCase(), one.comment.toLowerCase(), one.path.toLowerCase()];
    const score = asked.reduce(
      (sum, word) =>
        sum +
        (name === word ? 12 : name.includes(word) ? 6 : 0) +
        (comment.includes(word) ? 2 : 0) +
        (path.includes(word) ? 1 : 0),
      0,
    );
    return score ? [{ one, by, score: score + (by.length ? 2 : 0) }] : [];
  });
  const best = scored.sort((one, other) => other.score - one.score).slice(0, MOST_FOUND);
  if (!best.length) {
    return `Nothing Plicea offers a tool is about ${words}. Try other words, or read a tool that does it with tool_builder_list_tools and tool_builder_read_source.`;
  }
  const more = scored.length - best.length;
  return `${best
    .map(({ one, by }) => {
      const owner = toolAt(one.path);
      const use = by.length ? `the ${by.join(' and the ')} can take it` : 'its type alone can be taken (import type)';
      return `${one.path}:${one.line} (${use}${owner && by.length ? `; needs ${owner}` : ''})\nimport from ${quoted(`../../../../${one.path.slice(4).replace(/\.tsx?$/, '')}`)} in tool.ts, one ../ more in a folder\n${one.comment ? `${one.comment.slice(0, 500)}\n` : ''}${one.text}`;
    })
    .join('\n\n')}${more > 0 ? `\n\n${more} more fit less well.` : ''}`;
}
