/* A tool is added by adding its folder (etalii.adp spec 110, FR-014): in a copy of the committed sources, a sample
   tool's folder is added (its statements, its kind, its settings schema, what a new one starts with, its part of
   the New Project wizard and its view), the discovery of tools.mjs must find it in its folder (what it makes while bundling), and what is left must pass the
   type check of the pages with no committed file outside the new folder changed. A tool that needed another tool's
   folder, or a combined file of its set, to be written again for it fails here.

   node test/tools/addable.mjs */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve('.');
/* the folder of the sample tool's one version, as every tool's files are in (src/tools/<set>/<tool>/<version>/) */
const SAMPLE = 'src/tools/adp-users/sample-addable/0.0.1';
/* what the build writes and the type check reads, which no commit holds */
const WRITTEN = ['src/core/storage/gen', 'src/core/service/example/gen'];

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' });
const copy = mkdtempSync(join(tmpdir(), 'plicea-addable-'));
try {
  for (const file of git(ROOT, 'ls-files', '-z').split('\0').filter(Boolean)) {
    mkdirSync(dirname(join(copy, file)), { recursive: true });
    cpSync(join(ROOT, file), join(copy, file));
  }
  for (const folder of WRITTEN) {
    cpSync(join(ROOT, folder), join(copy, folder), { recursive: true });
  }
  symlinkSync(join(ROOT, 'node_modules'), join(copy, 'node_modules'), 'dir');
  git(copy, 'init', '-q');
  git(copy, 'add', '-A');
  git(copy, '-c', 'user.name=addable', '-c', 'user.email=addable@example.invalid', 'commit', '-q', '-m', 'sources');

  /* the sample tool: everything a tool says of itself, in its own folder */
  const files = {
    'tool.ts': `/* A sample tool, added by test/tools/addable.mjs. */
import type { ToolKind, ToolPlace, ToolShared } from '../../../../core/platform/kind';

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

export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { kind, at, runsOn } satisfies ToolShared;
`,
    'disk/starter.ts': `export const newExampleFile = (name: string): string => \`# \${name}\`;

export const newEmptyFile = newExampleFile;
`,
    'disk/wizard.ts': `import type { WizardPart } from '../../../../../core/platform/kind/wizard';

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
    'settings-schema.json':
      JSON.stringify(
        {
          $schema: 'https://json-schema.org/draft/2020-12/schema',
          $id: 'https://plicea.net/tools/adp/sample-addable/settings-schema.json',
          title: 'Sample',
          description: 'The settings of a sample tool.',
          type: 'object',
          allOf: [{ $ref: '../tools-settings-common-schema.json#/$defs/element' }],
          properties: { kind: { const: 'adp/sample-addable@0.0.1' } },
        },
        null,
        2,
      ) + '\n',
    'client/client.ts': `import type { ToolClient } from '../../../../../core/client/contract/statement';
import { shows, view } from './view';

export const tool = { view, shows } satisfies ToolClient;
`,
    'client/view.ts': `import type { Tool } from '../../../../../core/client/portal/tool/kit';
import { code } from '../../../../base/library-designers/0.0.1/code';

export const view: Tool = code();

export const shows = ['text'] as const;
`,
  };
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(copy, SAMPLE, file)), { recursive: true });
    writeFileSync(join(copy, SAMPLE, file), text);
  }

  execFileSync('node', ['scripts/tools.mjs'], { cwd: copy, stdio: 'inherit' });
  const { SETS, toolsOf } = await import(pathToFileURL(join(copy, 'scripts/tools.mjs')).href);
  if (!toolsOf(copy, SETS).some(one => one.folder === 'sample-addable')) {
    throw new Error('tools.mjs did not find the sample tool');
  }
  const changed = git(copy, 'status', '--porcelain')
    .split('\n')
    .filter(line => line && !line.slice(3).startsWith(`${dirname(SAMPLE)}/`));
  if (changed.length) {
    throw new Error(`adding a tool's folder changed committed files outside it:\n${changed.join('\n')}`);
  }
  execFileSync(process.execPath, [join(copy, 'node_modules/typescript/bin/tsc'), '--noEmit', '-p', '.'], {
    cwd: copy,
    stdio: 'inherit',
  });
  console.log('a tool is added by adding its folder: no other committed file changes');
} finally {
  /* git may still tidy up after its commit, in the background */
  rmSync(copy, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
