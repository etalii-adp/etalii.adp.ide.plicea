/* What Oxlint says of lines of code, as `npm run lint` runs it, for the tests of the lint rules of our own. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/* the compiler's settings beside the code, for the rules that go by types */
const TYPED = JSON.stringify({
  compilerOptions: {
    strict: true,
    target: 'ES2022',
    module: 'ESNext',
    typeRoots: [resolve('node_modules/@types')],
    types: ['node'],
  },
});

/* the rules that refuse a line of code, with the settings of the program or of its scripts */
export function refusedBy(
  config: string,
  lines: readonly string[],
  name = 'code.ts',
  more: readonly string[] = [],
): string[][] {
  const at = mkdtempSync(join(tmpdir(), 'plicea-lint-'));
  try {
    const file = join(at, name);
    writeFileSync(file, lines.join('\n') + '\n');
    writeFileSync(join(at, 'tsconfig.json'), TYPED);
    let said: string;
    try {
      const oxlint = resolve('node_modules/oxlint/bin/oxlint');
      said = execFileSync(
        process.execPath,
        [oxlint, '--quiet', '--format=json', ...more, '-c', resolve(config), file],
        {
          encoding: 'utf8',
        },
      );
    } catch (error) {
      said = (error as { stdout: string }).stdout;
    }
    const { diagnostics } = JSON.parse(said) as {
      diagnostics: Array<{ code: string; labels: Array<{ span: { line: number } }> }>;
    };
    return lines.map((_, i) => diagnostics.filter(one => one.labels[0]?.span.line === i + 1).map(one => one.code));
  } finally {
    rmSync(at, { recursive: true, force: true });
  }
}
