/* The interface of a tool to the page (src/common/tool/): every name it gives is one a tool uses, so that it says what
   the tools need of the page and no more, and host and kit name nothing twice. */
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';

async function sources(dir: string): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await sources(path)));
    else if (/\.tsx?$/.test(entry.name)) found.push(path);
  }
  return found;
}
/* the names a module of the interface gives, from its export statements */
const given = (text: string): string[] =>
  [...text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/g)].flatMap(m =>
    m[1]
      .split(',')
      .map(name => name.trim().replace(/^type\s+/, ''))
      .filter(Boolean),
  );
/* the names a tool takes from a module of the interface */
const taken = (text: string, module: 'host' | 'kit'): string[] =>
  [
    ...text.matchAll(
      new RegExp(`(?:import|export)\\s+(?:type\\s+)?\\{([^}]*)\\}\\s+from\\s+'[./]+common/tool/${module}'`, 'g'),
    ),
  ].flatMap(m =>
    m[1]
      .split(',')
      .map(name =>
        name
          .trim()
          .replace(/^type\s+/, '')
          .replace(/\s+as\s+\w+$/, ''),
      )
      .filter(Boolean),
  );

test('every name of the interface of a tool is one a tool uses, and host and kit name nothing twice', async () => {
  const tools = [...(await sources('src/tools')), ...(await sources('src/admin/tools'))];
  const texts = await Promise.all(tools.map(file => readFile(file, 'utf8')));
  const names = { host: [] as string[], kit: [] as string[] };
  for (const module of ['host', 'kit'] as const) {
    names[module] = given(await readFile(`src/common/tool/${module}.ts`, 'utf8'));
    const used = new Set(texts.flatMap(text => taken(text, module)));
    assert.ok(names[module].length > 0, module);
    assert.deepEqual(
      names[module].filter(name => !used.has(name)),
      [],
      `${module}.ts gives names no tool uses`,
    );
    assert.deepEqual(
      [...used].filter(name => !names[module].includes(name)),
      [],
      `tools take names ${module}.ts does not give`,
    );
  }
  assert.deepEqual(
    names.host.filter(name => names.kit.includes(name)),
    [],
  );
});
