/* What a new Node.js solution starts with: a package.json of a private root of workspaces, of ES modules, whose packages
   are the folders of packages/, built with tsc -b and tested with the test runner of Node.js, as npm init -w starts
   one; where the agent adds one, the same file without workspaces, scripts or dependencies. */
/* a name npm takes, made of the item's: in lower case, its words joined by hyphens */
const npmName = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'solution';

/* the file as npm writes it, with two spaces and a line ending at the end */
const written = (data: Readonly<Record<string, unknown>>): string => JSON.stringify(data, null, 2) + '\n';

export const newExampleFile = (name: string): string =>
  written({
    name: npmName(name),
    version: '1.0.0',
    private: true,
    type: 'module',
    workspaces: ['packages/*'],
    scripts: { build: 'tsc -b', test: 'node --test' },
    devDependencies: { '@types/node': '^22.0.0', typescript: '^5.7.0' },
  });
export const newEmptyFile = (name: string): string =>
  written({ name: npmName(name), version: '1.0.0', private: true, workspaces: [] });
