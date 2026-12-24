/* What a new workflow starts with: one that GitHub runs as it is, on every push and by hand, with one job of two steps.
   Like every starter of a text it has no final line ending: the file that is made of it gets one. */
const titled = (name: string): string => {
  const title = name.replace(/\s+/g, ' ').trim() || 'Build';
  return /^[A-Za-z][\w .()/-]*$/.test(title) && !/^(true|false|null)$/i.test(title)
    ? title
    : `'${title.replace(/'/g, "''")}'`;
};

/* what a person adds */
export const newExampleFile = (name: string): string =>
  [
    `name: ${titled(name)}`,
    '',
    'on:',
    '  push:',
    '    branches: [main]',
    '  workflow_dispatch:',
    '',
    'permissions:',
    '  contents: read',
    '',
    'jobs:',
    '  build:',
    '    name: Build',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - name: Check out the code',
    '        uses: actions/checkout@v7',
    '      - name: Say hello',
    '        run: echo "Hello from $GITHUB_REPOSITORY"',
  ].join('\n');

/* what the agent's add_item adds, to fill it itself: started by hand, with no job yet */
export const newEmptyFile = (name: string): string =>
  [`name: ${titled(name)}`, '', 'on:', '  workflow_dispatch:', '', 'jobs: {}'].join('\n');
