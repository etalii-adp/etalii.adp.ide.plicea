/* A tool is added by adding its folder (etalii.adp spec 110, FR-014): in a copy of the committed sources, a sample
   tool's folder is added (its statements, its kind, its settings schema, what a new one starts with, its part of
   the New Project wizard and its view), the gatherers are written again from the folders (tools.mjs), and what is left must pass the
   type check of the pages with no committed file outside the new folder changed. A tool that needed another tool's
   folder, or a combined file of its set, to be written again for it fails here.

   node test/tools/addable.mjs */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve('.');
const SAMPLE = 'src/tools/adp/sample-addable';
/* what the build writes and the type check reads, which no commit holds */
const WRITTEN = ['src/storage/gen', 'src/service/example/gen'];

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' });
const copy = mkdtempSync(join(tmpdir(), 'plicea-addable-'));
try {
  for (const file of git(ROOT, 'ls-files', '-z').split('\0').filter(Boolean)) {
    mkdirSync(dirname(join(copy, file)), { recursive: true });
    cpSync(join(ROOT, file), join(copy, file));
  }
  for (const folder of WRITTEN) cpSync(join(ROOT, folder), join(copy, folder), { recursive: true });
  symlinkSync(join(ROOT, 'node_modules'), join(copy, 'node_modules'), 'dir');
  git(copy, 'init', '-q');
  git(copy, 'add', '-A');
  git(copy, '-c', 'user.name=addable', '-c', 'user.email=addable@example.invalid', 'commit', '-q', '-m', 'sources');

  /* the sample tool: everything a tool says of itself, in its own folder */
  const files = {
    'disk/tools-kind.ts': `/* A sample tool, added by test/tools/addable.mjs. */
import type { ToolKind } from '../../../kind';

export const kind = {
  name: 'sampleaddable',
  called: 'sample-addable',
  label: 'Sample',
  icon: 'note',
  colour: 'green',
  stored: '.sample.md',
  tool: 'code',
  word: 'Editor',
  files: true,
} as const satisfies ToolKind;

export const at = 990;
`,
    'disk/tools-starter.ts': `export const starter = (name: string): string => \`# \${name}\`;
`,
    'disk/tools-wizard.ts': `import type { WizardPart } from '../../../kind';

export const wizard = {
  options: [{ question: 'delivery', id: 'sample', label: 'Sample', about: 'A sample tool', at: 90 }],
  recipes: ({ all, item }) => [
    {
      id: 'sample',
      name: 'Sample',
      area: 'Documentation',
      sizes: all,
      needs: ['sample'],
      about: 'A sample tool.',
      elements: [item('Sample', 'sampleaddable')],
      at: 990,
    },
  ],
} satisfies WizardPart;
`,
    'disk/tools-settings-schema.json':
      JSON.stringify(
        {
          $schema: 'https://json-schema.org/draft/2020-12/schema',
          $id: 'https://plicea.net/tools/adp/sample-addable/tools-settings-schema.json',
          title: 'Sample',
          description: 'The settings of a sample tool.',
          type: 'object',
          allOf: [{ $ref: '../tools-settings-common-schema.json#/$defs/element' }],
          properties: { kind: { const: 'adp/sample-addable@0.0.1' } },
        },
        null,
        2,
      ) + '\n',
    'tool.ts': `import type { ToolShared } from '../../kind';
import { at, kind } from './disk/tools-kind';
import { starter } from './disk/tools-starter';
import { wizard } from './disk/tools-wizard';

export const tool = { kind, at, starter, wizard } satisfies ToolShared;
`,
    'client/tool.ts': `import type { ToolClient } from '../../../client/statement';
import { shows, view } from './tools-view';

export const tool = { view, shows } satisfies ToolClient;
`,
    'client/tools-view.ts': `import { host } from '../../../../client/common/tool/host';
import { toolBy, type Tool } from '../../../../client/common/tool/kit';

export const view: Tool = toolBy(() => host.tools.code());

export const shows = ['text'] as const;
`,
  };
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(copy, SAMPLE, file)), { recursive: true });
    writeFileSync(join(copy, SAMPLE, file), text);
  }

  execFileSync('node', ['tools.mjs'], { cwd: copy, stdio: 'inherit' });
  const kinds = readFileSync(join(copy, 'src/tools/adp/tools-statements.ts'), 'utf8');
  if (!kinds.includes('sample-addable')) throw new Error('tools.mjs did not gather the sample tool');
  const changed = git(copy, 'status', '--porcelain')
    .split('\n')
    .filter(line => line && !line.slice(3).startsWith(`${SAMPLE}/`));
  if (changed.length)
    throw new Error(`adding a tool's folder changed committed files outside it:\n${changed.join('\n')}`);
  execFileSync(join(copy, 'node_modules/.bin/tsc'), ['--noEmit', '-p', '.'], { cwd: copy, stdio: 'inherit' });
  console.log('a tool is added by adding its folder: no other committed file changes');
} finally {
  rmSync(copy, { recursive: true, force: true });
}
