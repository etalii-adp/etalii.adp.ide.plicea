/* What the standard says of the anchor points of each draw rule, as mil-sym-ts documents its DrawRules, kept word for
   word in anchor-points.ts and shown while a graphic is drawn (Peter, 2026-12-15). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { ANCHOR_POINTS } from '../anchor-points';
import { anchorGuide } from '../client/public';
import { present } from '../../../../../core/platform/present';

/* the anchor points of each draw rule as the installed package documents them */
function documented(): Record<string, string> {
  const require = createRequire(import.meta.url);
  const types = require.resolve('@armyc2.c5isr.renderer/mil-sym-ts-web').replace(/[^/\\]+$/, 'C5Ren.d.mts');
  const text = readFileSync(types, 'utf8');
  const from = text.indexOf('declare class DrawRules');
  const rules = text.slice(from, text.indexOf('\n}', from));
  const found: Record<string, string> = {};
  for (const [, doc, name] of rules.matchAll(/\/\*\*([\s\S]*?)\*\/\s*static readonly (\w+): number;/g)) {
    const flat = present(doc, 'doc')
      .replace(/^\s*\* ?/gm, '')
      .replace(/\s+/g, ' ')
      .trim();
    const anchors = /Anchor Points:(.*?)(?:Size\/Shape:|Orientation:|Used by:|$)/.exec(flat)?.[1]?.trim();
    if (anchors) {
      found[present(name, 'name')] = anchors;
    }
  }
  return found;
}

test('the anchor points of each draw rule are what the installed mil-sym-ts documents', () => {
  assert.deepEqual(ANCHOR_POINTS, documented());
});

test('a graphic is guided by the anchor points of its draw rule: the main attack from the tip of its arrowhead', async () => {
  assert.match(
    (await anchorGuide('app6b', 'GFGPOLAGM------')) ?? '',
    /^The symbol requires N anchor points.*Point 1 defines the tip of the arrowhead/,
  );
  assert.match((await anchorGuide('app6b', 'GFGPGLB--------')) ?? '', /at least two anchor points/);
  assert.equal(await anchorGuide('app6b', 'SFGPUCI--------'), undefined);
});
