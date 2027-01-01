/* The causal loop diagrams of the examples teach what a loop is: none marks a loop as another than its relations make
   it, and none has a variable that is connected to nothing (the tool's own checks). */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse } from 'yaml';
import { userTools } from '../../src/core/loader/set';

test('no causal loop diagram of the examples says of a loop what its relations do not', async () => {
  const check = userTools().checks?.['knowledge-causal-loop'];
  assert.ok(check);
  const files = readdirSync('examples', { recursive: true, encoding: 'utf8' }).filter(file => file.endsWith('.cld'));
  assert.ok(files.length > 10, `${files.length} diagrams`);
  const wrong: string[] = [];
  for (const file of files) {
    const text = readFileSync(join('examples', file), 'utf8');
    const document: unknown = parse(text);
    const found = await check({ text, document });
    wrong.push(...found.map(one => `${file}: ${typeof one === 'string' ? one : one.message}`));
  }
  assert.deepEqual(wrong, []);
});
