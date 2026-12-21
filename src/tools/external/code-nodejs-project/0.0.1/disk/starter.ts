/* What a new Node.js project starts with: the package.json of a library of ES modules written in TypeScript, which
   Node.js runs as it is, built with tsc -b and tested with the test runner of Node.js, as npm init starts one; where the
   agent adds one, the same file with no more than its name, version and type. */

/* a name npm takes, made of the item's: in lower case, its words joined by hyphens */
const npmName = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'package';

/* the file as npm writes it, with two spaces and a line ending at the end */
const written = (data: Readonly<Record<string, unknown>>): string => JSON.stringify(data, null, 2) + '\n';

export const newExampleFile = (name: string): string =>
  written({
    name: npmName(name),
    version: '1.0.0',
    type: 'module',
    exports: './src/index.ts',
    scripts: { build: 'tsc -b', test: 'node --test' },
  });
export const newEmptyFile = (name: string): string =>
  written({ name: npmName(name), version: '1.0.0', type: 'module' });
