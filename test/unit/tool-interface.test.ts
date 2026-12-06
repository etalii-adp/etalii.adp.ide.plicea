/* The contract between the page and its tools (src/common/tool/): every name of the kit and everything the host
   offers is something a tool uses, so that it says what the tools need of the page and no more. */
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
      .map(name =>
        name
          .trim()
          .replace(/^type\s+/, '')
          .replace(/^\w+\s+as\s+/, ''),
      )
      .filter(Boolean),
  );
/* the names a tool takes from the kit */
const taken = (text: string): string[] =>
  [...text.matchAll(/(?:import|export)\s+(?:type\s+)?\{([^}]*)\}\s+from\s+'[./]+common\/tool\/kit'/g)].flatMap(m =>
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
/* what the host offers, as group.member, from the interfaces of contract.ts that ToolHost is made of */
function offered(contract: string): string[] {
  const text = contract.replace(/\/\*[\s\S]*?\*\//g, '');
  const body = (name: string): string =>
    /\{([\s\S]*?)\n\}/.exec(text.slice(text.indexOf(`export interface ${name} `)))![1];
  return [...body('ToolHost').matchAll(/readonly (\w+): (\w+);/g)].flatMap(([, group, type]) =>
    [...body(type!).matchAll(/^ {2}(?:readonly )?(\w+)[(<:?]/gm)].map(m => `${group}.${m[1]}`),
  );
}

test('every name of the kit is one a tool uses', async () => {
  const tools = [...(await sources('src/tools')), ...(await sources('src/admin/tools'))];
  const texts = await Promise.all(tools.map(file => readFile(file, 'utf8')));
  const names = given(await readFile('src/common/tool/kit.ts', 'utf8'));
  const used = new Set(texts.flatMap(taken));
  assert.ok(names.length > 0);
  assert.deepEqual(
    names.filter(name => !used.has(name)),
    [],
    'kit.ts gives names no tool uses',
  );
});

test('everything the host offers is something a tool asks for, and a tool asks the host for nothing it lacks', async () => {
  const tools = [...(await sources('src/tools')), ...(await sources('src/admin/tools'))];
  /* the kit's Leads and ItemIcon ask the host for the icon of an item, for the tools that draw them */
  const text = (await Promise.all([...tools, 'src/common/tool/leads.tsx'].map(file => readFile(file, 'utf8')))).join(
    '\n',
  );
  const offers = offered(await readFile('src/common/tool/contract.ts', 'utf8'));
  assert.ok(offers.length > 40, String(offers.length));
  const asked = new Set([...text.matchAll(/\bhost\s*\.(\w+)\s*\.(\w+)/g)].map(m => `${m[1]}.${m[2]}`));
  assert.deepEqual(
    offers.filter(offer => !asked.has(offer)),
    [],
    'the host offers what no tool asks for',
  );
  assert.deepEqual(
    [...asked].filter(one => !offers.includes(one)),
    [],
    'tools ask what the contract does not name',
  );
});
