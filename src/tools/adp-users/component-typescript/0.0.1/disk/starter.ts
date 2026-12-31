/* What the folder of a new TypeScript component starts with (etalii.adp spec 124, FR-022): the settings its types are
   checked with and it is built by, and, where a person adds it, a small function that shows both work. The agent writes
   the sources itself. */
import type { NewFolder } from '../../../../../core/platform/kind';

const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

/* a name npm takes, made of the name of the item */
const packageName = (name: string): string =>
  name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join('-') || 'component';

const settings = (name: string): Record<string, string> => ({
  'package.json': json({
    name: packageName(name),
    version: '0.1.0',
    type: 'module',
    exports: { '.': { types: './dist/index.d.ts', import: './dist/index.js' } },
    files: ['dist'],
    scripts: { build: 'tsc -p .' },
    devDependencies: { typescript: '^6.0.3' },
  }),
  'tsconfig.json': json({
    compilerOptions: {
      target: 'ES2022',
      module: 'ESNext',
      moduleResolution: 'Bundler',
      lib: ['ES2022', 'DOM', 'DOM.Iterable'],
      jsx: 'react-jsx',
      strict: true,
      skipLibCheck: true,
      rootDir: 'src',
      outDir: 'dist',
      declaration: true,
    },
    include: ['src'],
  }),
  '.gitignore': 'node_modules/\ndist/\n.user.adp\n',
});

const SOURCE = `/** Greets someone by their name. */
export function greeting(name: string): string {
  return \`Hello, \${name}!\`;
}
`;

/** The files of a new component, and its first source where a person adds it. */
export const newFolder = (name: string, by: 'person' | 'agent'): NewFolder => ({
  files: settings(name),
  ...(by === 'person'
    ? {
        items: [
          {
            kind: 'structure-group',
            name: 'Source',
            disk: 'src',
            items: [{ kind: 'source-typescript', name: 'Exports', disk: 'index.ts', text: SOURCE }],
          },
        ],
      }
    : {}),
});
