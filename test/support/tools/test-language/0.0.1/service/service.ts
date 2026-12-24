/* What the language of the tests says of itself to the service (src/core/platform/service/statement.ts, ToolService): a
   call that says which file it was asked for, and one that tells what is wrong in files as a language service does. */
import type { FoundInFile, ToolCalls } from '../../../../../../src/core/platform/service/tool-service';
import type { ToolService } from '../../../../../../src/core/platform/service/statement';
import { languageCalls, type LanguageSaid } from '../../../../../../src/tools/ide/ide-language/0.0.1/public';
import { named } from '../tool';

/* its language service: the language server of ide-language's tests, a program of Node.js */
const io = { commands: ['node'] } as const;
export const said: LanguageSaid = {
  name: named.label,
  endings: named.serves,
  id: () => named.name,
  program: {
    tool: { named, io },
    find: () => Promise.resolve({ command: process.execPath, path: [] }),
    arguments: [`${process.cwd()}/src/tools/ide/ide-language/0.0.1/tests/server.mjs`],
  },
};

const FILE = {
  type: 'string',
  description: 'The file, by its address from the root of the project',
  maxLength: 1000,
} as const;

const calls: ToolCalls = {
  ...languageCalls(said),
  served: {
    title: 'Say the file',
    arguments: { type: 'object', properties: { file: FILE }, required: ['file'] },
    run: (args: { file: string }, host) => ({ file: args.file, item: host.item }),
    agent: {
      description: 'Says which file it was asked for, and the item it was asked on.',
      meta: { title: 'Say the file', effect: { does: 'reads', repeatable: true } },
      said: (answer: { file: string; item: string }) => `${answer.file} is served for ${answer.item}`,
    },
  },
  tell: {
    title: 'Tell what is wrong',
    arguments: {
      type: 'object',
      properties: {
        file: FILE,
        source: { type: 'string', description: 'Who found it', maxLength: 100 },
        found: { type: 'string', description: 'What was found, as the JSON of a list of findings', maxLength: 10_000 },
        forget: { type: 'boolean', description: 'Whether all the source told is taken away instead' },
      },
      required: ['file', 'source', 'found'],
    },
    run(args: { file: string; source: string; found: string; forget?: boolean }, host) {
      if (args.forget) {
        host.forgets?.(args.source);
      } else {
        host.found?.(args.source, { [args.file]: JSON.parse(args.found) as FoundInFile[] });
      }
      return null;
    },
  },
};

export const tool = { calls } satisfies ToolService;
