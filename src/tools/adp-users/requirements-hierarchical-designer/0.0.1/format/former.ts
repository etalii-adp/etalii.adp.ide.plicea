/* The form the requirements of Plicea had before the Hierarchical Requirement Designer (the tool
   knowledge-requirements): one JSON document of goals with the requirements under them, each with an id, a title, a
   text, a state and a priority. A file still in that form is read as the requirement document it becomes: a goal is an
   item and what is under it a requirement, numbered in the order they are written, the text the description, the
   state a state of the designer and the priority a tag. The first change writes it in the designer's form. */
import { ENVELOPE, numberOf } from './body';

interface FormerRequirement {
  id?: unknown;
  title?: unknown;
  text?: unknown;
  state?: unknown;
  priority?: unknown;
  children?: unknown;
}

const STATES: Readonly<Record<string, string>> = {
  Draft: 'proposed',
  Approved: 'accepted',
  Implemented: 'done',
  Verified: 'done',
};

/* a title on one line that does not end in a word the designer reads as a tag, a category or a state */
const titleOf = (value: unknown): string => {
  const title = (typeof value === 'string' ? value : '').replace(/\s+/g, ' ').trim() || 'Untitled';
  return /(^|\s)(#\S+|category:\S+|state:\S+)$/.test(title) ? `${title}.` : title;
};

/* The requirement document a text in the former form reads as, or undefined where the text is not in that form. `name`
   is the document's title. */
export function fromFormer(text: string, name = 'Requirements'): string | undefined {
  if (!text.trimStart().startsWith('{')) {
    return undefined;
  }
  let read: unknown;
  try {
    read = JSON.parse(text);
  } catch {
    return undefined;
  }
  const list = (read as { requirements?: unknown } | null)?.requirements;
  if (!Array.isArray(list)) {
    return undefined;
  }
  const counts = { item: 0, requirement: 0 };
  const lines: string[] = [];
  const write = (entries: readonly FormerRequirement[], depth: number): void => {
    for (const entry of entries) {
      const children = Array.isArray(entry.children) ? (entry.children as FormerRequirement[]) : [];
      const item = depth === 0 || children.length > 0;
      const number = numberOf(item, item ? ++counts.item : ++counts.requirement);
      const state = typeof entry.state === 'string' ? STATES[entry.state] : undefined;
      const words = [
        ...(typeof entry.priority === 'string' && entry.priority ? [`#${entry.priority.toLowerCase()}`] : []),
        ...(!item && state ? [`state:${state}`] : []),
      ];
      const indent = '  '.repeat(depth);
      lines.push(`${indent}- ${number} ${titleOf(entry.title)}${words.length ? ` ${words.join(' ')}` : ''}`);
      const described = typeof entry.text === 'string' ? entry.text.trim() : '';
      for (const line of described ? described.split(/\r?\n/) : []) {
        if (line.trim()) {
          lines.push(`${indent}  ${line.trim().replace(/^([-*+])(\s)/, '\\$1$2')}`);
        }
      }
      write(children, depth + 1);
    }
  };
  write(list as FormerRequirement[], 0);
  return [
    ENVELOPE,
    `<!-- last: ${numberOf(true, counts.item)} ${numberOf(false, counts.requirement)} -->`,
    `# ${name}`,
    '',
    '## Requirements',
    '',
    ...lines,
    '',
    '## Assessments',
    '',
  ].join('\n');
}

/* a text as the designer reads it: the requirement document a former one becomes, or the text as it is */
export const textNow = (text: string, name?: string): string => fromFormer(text, name) ?? text;
