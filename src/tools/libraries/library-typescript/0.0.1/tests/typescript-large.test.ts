/* A component of 200 source files, checked and after an edit (SC-007): a guard against becoming many times slower. */
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkTypeScript } from '../check';
import { checkedAt, placed } from './sets';

const FILES = 200;
/* many times what each takes, for a busy computer */
const FIRST_MS = 60_000;
const NEXT_MS = 30_000;

const part = (at: number, end: string): string => `import { useMemo, useState } from 'react';
${at ? `import { Part${at - 1} } from './part-${at - 1}';` : ''}
export interface Part${at}Props { readonly rows: readonly { readonly id: string; readonly width: number }[] }
export function Part${at}({ rows }: Part${at}Props) {
  const [chosen, choose] = useState<string>();
  const total = useMemo(() => rows.reduce((sum, row) => sum + row.width, 0), [rows]);
  return (
    <ul title={String(total)}>
      {rows.map(row => <li key={row.id} onClick={() => choose(row.id)}>{row.id === chosen ? row.width : row.id}</li>)}
      ${at ? `<Part${at - 1} rows={rows} />` : ''}
    </ul>
  );
}
${end}`;

test('a component of 200 files is checked, and again after an edit', async () => {
  const folder = await placed(
    Object.fromEntries(Array.from({ length: FILES }, (_, at) => [`src/part-${at}.tsx`, part(at, '')])),
  );
  const start = performance.now();
  assert.equal((await checkTypeScript(checkedAt(folder).checked)).errors, 0);
  const first = performance.now();
  await writeFile(join(folder, 'src/part-7.tsx'), part(7, 'export const wrong: string = 1;\n'));
  assert.equal((await checkTypeScript(checkedAt(folder).checked)).errors, 1);
  const next = performance.now();
  console.log(`checked in ${Math.round(first - start)} ms, after an edit in ${Math.round(next - first)} ms`);
  assert.ok(first - start < FIRST_MS && next - first < NEXT_MS);
});
