/* The files of the code of a tool: listed, read, written, changed and removed, each change one step of Undo. */
import type { ToolCall } from '../../../../../../core/platform/service/tool-call';
import type { Texts } from '../../format/work';
import { filesIn, pathIn, workOf, write } from './code';

const PATH = {
  type: 'string',
  description: 'The path of the file in the folder of the code, as client/view.ts.',
} as const;
const MOST_TEXT = 1_000_000;

export const list_files: ToolCall<
  Record<string, never>,
  { folder: string; files: Readonly<Record<string, number>>; others: readonly string[] }
> = {
  title: 'List the files of the tool',
  arguments: { type: 'object', properties: {} },
  looked: true,
  run: async (_args, host) => {
    const { folder } = await workOf(host);
    const { texts, others } = await filesIn(host, folder);
    return {
      folder,
      files: Object.fromEntries(Object.entries(texts).map(([path, text]) => [path, text.split('\n').length])),
      others,
    };
  },
  agent: {
    description: 'Lists the files of the code of the tool, each with how many lines it has.',
    meta: { title: 'List the files of the tool', effect: { does: 'reads' } },
    said: ({ folder, files, others }) =>
      `${folder} holds:\n${[...Object.entries(files).map(([path, lines]) => `- ${path} (${lines} lines)`), ...others.map(path => `- ${path} (no text)`)].join('\n') || 'nothing yet'}`,
  },
};

export const read_files: ToolCall<{ paths: readonly string[] }, Texts> = {
  title: 'Read files of the tool',
  arguments: {
    type: 'object',
    properties: {
      paths: {
        type: 'array',
        items: { type: 'string' },
        minItems: 1,
        maxItems: 30,
        description: 'The paths of the files, as tool_builder_list_files gives them.',
      },
    },
    required: ['paths'],
  },
  looked: true,
  run: async ({ paths }, host) => {
    const { folder } = await workOf(host);
    const read: Record<string, string> = {};
    for (const given of paths) {
      const path = pathIn(given);
      const text = await host.text?.(`${folder}/${path}`);
      if (text === undefined) {
        throw new Error(`There is no text ${path} in ${folder}.`);
      }
      read[path] = text;
    }
    return read;
  },
  agent: {
    description: 'Reads files of the code of the tool, whole.',
    meta: {
      title: 'Read files of the tool',
      effect: { does: 'reads' },
      examples: [{ paths: ['document.ts', 'client/opened.tsx'] }],
    },
    said: texts =>
      Object.entries(texts)
        .map(([path, text]) => `==== ${path}\n${text}`)
        .join('\n'),
  },
};

interface Wrote {
  readonly folder: string;
  readonly files: readonly string[];
}
export const write_files: ToolCall<{ files: ReadonlyArray<{ path: string; text: string }> }, Wrote> = {
  title: 'Write files of the tool',
  arguments: {
    type: 'object',
    properties: {
      files: {
        type: 'array',
        minItems: 1,
        maxItems: 60,
        description:
          'The files, each whole. A file that is there is written over, and one that is not is made, with its folder.',
        items: {
          type: 'object',
          properties: {
            path: PATH,
            text: { type: 'string', maxLength: MOST_TEXT, description: 'The whole text of the file.' },
          },
          required: ['path', 'text'],
        },
      },
    },
    required: ['files'],
  },
  run: async ({ files }, host) => {
    const { folder } = await workOf(host);
    const texts = Object.fromEntries(files.map(({ path, text }) => [pathIn(path, true), text]));
    await write(
      host,
      files.length === 1 ? `Write ${Object.keys(texts)[0] ?? ''}` : `Write ${files.length} Files`,
      folder,
      texts,
    );
    return { folder, files: Object.keys(texts) };
  },
  agent: {
    description:
      'Creates new files in the code of the tool and writes over those that are there, as many at once as you like, all of them or none, as one step of Undo: its code, tests (tests/*.test.ts), examples and test data (examples/) and documentation (docs/readme.md). tool.ts and package.json follow from the .adpt file and are not written. Then tool_builder_check.',
    meta: {
      title: 'Write files of the tool',
      effect: { does: 'changes' },
      examples: [{ files: [{ path: 'format/count.ts', text: 'export const count = 1;\n' }] }],
    },
    said: ({ folder, files }) =>
      `Written in ${folder}: ${files.join(', ')}. Check the code now with tool_builder_check.`,
  },
};

export const change_file: ToolCall<
  { path: string; find: string; replace?: string; all?: boolean },
  Wrote & { times: number }
> = {
  title: 'Change a part of a file of the tool',
  arguments: {
    type: 'object',
    properties: {
      path: PATH,
      find: {
        type: 'string',
        maxLength: MOST_TEXT,
        description: 'The part as it is in the file, with its line ends and spaces, long enough to be there once.',
      },
      replace: {
        type: 'string',
        maxLength: MOST_TEXT,
        description: 'What stands there instead; left out, the part is taken out.',
      },
      all: { type: 'boolean', description: 'true to change it everywhere it is in the file.' },
    },
    required: ['path', 'find'],
  },
  run: async ({ path: given, find, replace = '', all = false }, host) => {
    const { folder } = await workOf(host);
    const path = pathIn(given, true);
    const was = await host.text?.(`${folder}/${path}`);
    if (was === undefined) {
      throw new Error(`There is no text ${path} in ${folder}.`);
    }
    const parts = was.replaceAll('\r\n', '\n').split(find.replaceAll('\r\n', '\n'));
    const times = parts.length - 1;
    if (!times || (times > 1 && !all)) {
      throw new Error(
        times
          ? `That part is ${times} times in ${path}: give more of what is around it, or say all.`
          : `That part is not in ${path}. Read the file with tool_builder_read_files and give it as it is there.`,
      );
    }
    await write(host, `Change ${path}`, folder, { [path]: parts.join(replace) });
    return { folder, files: [path], times };
  },
  agent: {
    description:
      'Changes a part of a file of the code of the tool, which is found by its text. Use this for a small change in a long file, and tool_builder_write_files for a new file.',
    meta: {
      title: 'Change a part of a file of the tool',
      effect: { does: 'changes' },
      examples: [{ path: 'document.ts', find: 'name: string;', replace: 'name: string;\n  size: number;' }],
    },
    said: ({ files, times }) => `Changed ${files.join(', ')}${times > 1 ? ` in ${times} places` : ''}.`,
  },
};

export const remove_files: ToolCall<{ paths: readonly string[] }, Wrote> = {
  title: 'Remove files of the tool',
  arguments: {
    type: 'object',
    properties: {
      paths: {
        type: 'array',
        items: { type: 'string' },
        minItems: 1,
        maxItems: 200,
        description: 'The paths of the files.',
      },
    },
    required: ['paths'],
  },
  run: async ({ paths }, host) => {
    const { folder } = await workOf(host);
    const { texts, others } = await filesIn(host, folder);
    const gone = paths.map(one => pathIn(one, true));
    const absent = gone.filter(path => texts[path] === undefined && !others.includes(path));
    if (absent.length) {
      throw new Error(`There is no ${absent.join(', ')} in ${folder}. Nothing was removed.`);
    }
    await write(
      host,
      gone.length === 1 ? `Remove ${gone[0]}` : `Remove ${gone.length} Files`,
      folder,
      Object.fromEntries(gone.map(path => [path, null])),
    );
    return { folder, files: gone };
  },
  agent: {
    description: 'Removes files of the code of the tool, as one step of Undo.',
    meta: {
      title: 'Remove files of the tool',
      effect: { does: 'removes' },
      examples: [{ paths: ['client/thumb.tsx'] }],
    },
    said: ({ files }) => `Removed ${files.join(', ')}.`,
  },
};
