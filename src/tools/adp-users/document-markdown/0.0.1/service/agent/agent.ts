/* What a Markdown document offers the agent a person set (src/core/platform/service/agent.ts; an experiment): its outline and
   its text, and the functions that write it: the whole of it, a section under a heading, a passage replaced by
   another, and text added at its end. A section is everything from its heading to the next heading of its level or
   higher. Nothing here reads a disk. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, textArg, withMeta } from '../../../../../../core/platform/service/agent-kit';
import { headingWords, type MarkdownDocument } from '../../document';
import { meta } from './meta';
import { present } from '../../../../../../core/platform/present';

type Doc = MarkdownDocument;

/* a heading of the text: where its line is, its level and its words; a line in a fenced block is none */
interface Heading {
  line: number;
  level: number;
  words: string;
}
function headingsOf(text: string): Heading[] {
  const headings: Heading[] = [];
  let fenced = false;
  text.split('\n').forEach((line, at) => {
    if (/^\s{0,3}(```|~~~)/.test(line)) {
      fenced = !fenced;
    }
    const heading = fenced ? null : /^\s{0,3}(#{1,6})\s+(?!\s)(.*)/.exec(line);
    if (heading) {
      headings.push({
        line: at,
        level: present(heading[1], 'heading[1]').length,
        words: headingWords(present(heading[2], 'heading[2]')),
      });
    }
  });
  return headings;
}
/* the heading named, by its words, case and the #s aside; refused where none or two have them */
function headingAt(text: string, named: string): Heading {
  const asked = named
    .replace(/^#+\s*/, '')
    .trim()
    .toLowerCase();
  const all = headingsOf(text);
  const found = all.filter(heading => heading.words.toLowerCase() === asked);
  if (found.length === 1) {
    return present(found[0], 'found[0]');
  }
  if (found.length > 1) {
    throw new Error(`${found.length} headings say "${named}".`);
  }
  throw new Error(
    `No heading says "${named}". The headings are: ${all.map(heading => `"${heading.words}"`).join(', ') || 'none'}.`,
  );
}
/* text as it ends: with one line feed */
const ended = (text: string): string => text.trimEnd() + '\n';

/* What the agent is told of the document: its outline of headings, and its text. */
export function describe(doc: Doc): string {
  const outline = headingsOf(doc).map(heading => `${'  '.repeat(heading.level - 1)}- ${heading.words}`);
  return [`Outline (${outline.length} headings):`, ...outline, '', `Text (${doc.length} characters):`, '', doc].join(
    '\n',
  );
}

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'write_document',
    'Writes the whole document anew: what it says from now on, in Markdown.',
    { text: { type: 'string', description: 'The whole text, in Markdown.' } },
    ['text'],
    (_before, args) => ({ document: ended(textArg(args, 'text')), said: 'Wrote the document.', label: 'Write' }),
  ),
  fn(
    'write_section',
    'Writes what a section says under its heading, up to the next heading of its level or higher; where no heading says it, the section is added at the end.',
    {
      heading: { type: 'string', description: 'The words of its heading.' },
      text: {
        type: 'string',
        description: 'What it says under the heading, in Markdown; its own subsections included.',
      },
      level: {
        type: 'integer',
        minimum: 1,
        maximum: 6,
        description: 'The level of a heading that is added: 1 to 6; 2 where none.',
      },
    },
    ['heading', 'text'],
    (before, args) => {
      const named = textArg(args, 'heading');
      const body = textArg(args, 'text', true);
      const lines = before.split('\n');
      const found = headingsOf(before).find(
        heading => heading.words.toLowerCase() === named.replace(/^#+\s*/, '').toLowerCase(),
      );
      if (!found) {
        const level = Math.min(6, Math.max(1, typeof args.level === 'number' ? Math.round(args.level) : 2));
        const added = `${'#'.repeat(level)} ${named}\n\n${body}`;
        return {
          document: ended(before.trim() ? `${before.trimEnd()}\n\n${added}` : added),
          said: `Added the section "${named}".`,
          label: `Add ${named}`,
        };
      }
      const heading = headingAt(before, named);
      const next = headingsOf(before).find(one => one.line > heading.line && one.level <= heading.level);
      const end = next ? next.line : lines.length;
      const after = lines.slice(end).join('\n');
      const written = [...lines.slice(0, heading.line + 1), '', ...(body ? [body, '', ''] : [''])].join('\n');
      return {
        document: ended(next ? `${written}${after}` : written),
        said: `Wrote the section "${heading.words}".`,
        label: `Write ${heading.words}`,
      };
    },
  ),
  fn(
    'replace_text',
    'Replaces a passage of the document by another. The passage is found as it is written, and has to be there once, unless every one is replaced.',
    {
      find: { type: 'string', description: 'The passage as the document has it.' },
      replace: { type: 'string', description: 'What goes in its place; empty takes it away.' },
      every: { type: 'boolean', description: 'true replaces every one where it is there more than once.' },
    },
    ['find'],
    (before, args) => {
      const find = typeof args.find === 'string' ? args.find : '';
      if (!find) {
        throw new Error('find is a text that is not empty.');
      }
      const replace = typeof args.replace === 'string' ? args.replace : '';
      const count = before.split(find).length - 1;
      if (!count) {
        throw new Error('The document does not have that passage: read it, and give it as it is written.');
      }
      if (count > 1 && args.every !== true) {
        throw new Error(`The document has that passage ${count} times: give more of it, or set every to true.`);
      }
      return {
        document: before.split(find).join(replace),
        said: `Replaced ${count === 1 ? 'the passage' : `${count} passages`}.`,
        label: 'Replace text',
      };
    },
  ),
  fn(
    'append_text',
    'Adds text at the end of the document, as a paragraph of its own.',
    { text: { type: 'string', description: 'What is added, in Markdown.' } },
    ['text'],
    (before, args) => {
      const text = textArg(args, 'text');
      return {
        document: ended(before.trim() ? `${before.trimEnd()}\n\n${text}` : text),
        said: 'Added the text at the end.',
        label: 'Add text',
      };
    },
  ),
];

export const agent: AgentForm<Doc> = {
  name: 'markdown',
  about:
    'A Markdown document is text in Markdown, shown as rich text. Read it before you change it; change a part with write_section or replace_text rather than writing it all anew, so that what others wrote meanwhile stays.',
  read: source => source,
  write: doc => doc,
  describe,
  functions: withMeta(functions, meta),
};
