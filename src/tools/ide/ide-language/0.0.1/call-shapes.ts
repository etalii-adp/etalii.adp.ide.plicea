/* The arguments of what a page asks of a language, and what it is shown. */
import type { AgentParameters } from '../../../../core/platform/service/agent';

export const FILE = {
  type: 'string',
  description: 'The file, by its address from the root of the project, with forward slashes.',
  minLength: 1,
  maxLength: 1000,
} as const;
const LINE = { type: 'integer', description: 'The line, counted from 1.', minimum: 1, maximum: 10_000_000 } as const;
const COLUMN = {
  type: 'integer',
  description: 'The column, counted from 1.',
  minimum: 1,
  maximum: 10_000_000,
} as const;
const VERSION = {
  type: 'integer',
  description: 'The count of the text the page shows.',
  minimum: 0,
  maximum: Number.MAX_SAFE_INTEGER,
} as const;
/* the most text of one file a page tells: a larger file gets no help */
export const MOST_TEXT = 2_000_000;
const TEXT = { type: 'string', description: 'The whole text of the file.', maxLength: MOST_TEXT } as const;

export const NONE: AgentParameters = { type: 'object', properties: {} };
export const SHOWN: AgentParameters = {
  type: 'object',
  properties: { file: FILE, text: TEXT, version: VERSION },
  required: ['file', 'text', 'version'],
};
export const PLACE: AgentParameters = {
  type: 'object',
  properties: { file: FILE, line: LINE, column: COLUMN, version: VERSION },
  required: ['file', 'line', 'column'],
};

export const RENAME: AgentParameters = {
  type: 'object',
  properties: {
    file: FILE,
    line: LINE,
    column: COLUMN,
    to: { type: 'string', description: 'The new name.', minLength: 1, maxLength: 500 },
    apply: {
      type: 'boolean',
      description:
        'True to change the files. False to list the files that would change, and how many places in each, without changing anything.',
    },
  },
  required: ['file', 'line', 'column', 'to', 'apply'],
};

export const FIX: AgentParameters = {
  type: 'object',
  properties: {
    file: FILE,
    line: LINE,
    column: COLUMN,
    version: VERSION,
    fix: {
      type: 'string',
      description: 'The number of the fix, as the list of fixes of this place gives it, such as 2 or 4.1.',
      maxLength: 30,
    },
    title: {
      type: 'string',
      description: 'The title of the fix, as the list gives it: a fix whose title is another by now is not applied.',
      minLength: 1,
      maxLength: 500,
    },
    apply: {
      type: 'boolean',
      description:
        'True to change the files. False to list the files that would change, and how many places in each, without changing anything.',
    },
  },
  required: ['file', 'line', 'column', 'fix', 'title', 'apply'],
};

export interface Shown {
  readonly file: string;
  readonly text: string;
  readonly version: number;
}
export interface Place {
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly version?: number;
}
