/* What a project reads as where a tool is not here (Peter, 2026-12-20, after every tool was taken away in turn and the
   Atlas example opened): each tool that can be taken away is left out of the kinds the examples are read with, together
   with every tool that cannot run without it, and every example still reads whole. An item of a kind nobody knows stays
   an item under its own name, with one error that says no tool here knows its kind, and nothing else is wrong: no file
   that "cannot be read", no folder whose other items went with it, no root that is silently something else. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TOOLS, COMMON } from 'plicea:tools';
import { readProject, type Part } from '../../src/core/disk/project';
import { sourcedSet } from '../../src/core/loader/packaged';
import { provideTools } from '../../src/core/loader/set';
import type { StoreHost } from '../../src/core/platform/service/store-host';
import { catalogue } from '../../src/core/service/common/catalogue';
import { GIVEN, USER_STATEMENTS } from '../../src/core/service/workspace/tools-given';
import { CATALOGUE, ROOTS, TAKEN, everyPart, typeOf, under } from '../support/examples';

const NAMED = present(USER_STATEMENTS.named, 'USER_STATEMENTS.named');
const calledOf = (kind: string): string => typeOf(kind).replace(/^adp\//, '');
/* the tools that cannot run without one of these, and those that cannot run without them */
function withDependents(tool: string): Set<string> {
  const gone = new Set([tool]);
  for (let grew = true; grew;) {
    grew = false;
    for (const [other, said] of Object.entries(NAMED)) {
      if (!gone.has(other) && (said.needs ?? []).some(need => !need.optional && gone.has(need.tool))) {
        gone.add(other);
        grew = true;
      }
    }
  }
  return gone;
}
const partsOf = (root: Part | undefined): Part[] => {
  const parts: Part[] = [];
  if (root) {
    everyPart(root, part => parts.push(part));
  }
  return parts;
};

test('with a tool and the tools that need it away, every example reads whole and says which items nobody knows', () => {
  const removable = Object.entries(NAMED).filter(([, said]) => !said.system && !said.kind?.system);
  assert.ok(removable.length > 60);
  const whole = new Map(
    ROOTS.map(root => [root, partsOf(readProject(under(root), CATALOGUE.kinds, TAKEN).root)] as const),
  );
  let unknown = 0;
  try {
    for (const [tool] of removable) {
      const gone = withDependents(tool);
      /* a tool another tool of Plicea's own cannot run without is never away */
      if ([...gone].some(one => NAMED[one]?.system || NAMED[one]?.kind?.system)) {
        continue;
      }
      /* the sets as they are made of the folders that are left: no kind, no form on disk, no key of an entry and no
         settings schema of a tool that is away */
      const { sets, readers } = sourcedSet<StoreHost>(
        TOOLS.filter(one => !gone.has(one.tool)),
        COMMON,
      );
      provideTools({ ...sets, readers });
      const left = catalogue().kinds;
      for (const root of ROOTS) {
        const where = `examples/${root} without ${[...gone].join(', ')}`;
        const read = readProject(under(root), left, TAKEN);
        const parts = new Map(partsOf(read.root).map(part => [part.id, part]));
        /* every item that is entered, and every item of a kind that is still here, is an item as before; a file nobody
           entered is an item by the ending of its kind alone, and is a file beside the items without its tool */
        const lost = (part: Part): boolean => gone.has(calledOf(part.kind));
        for (const part of present(whole.get(root), 'whole.get(root)').filter(one => one.entered || !lost(one))) {
          assert.ok(parts.has(part.id), `${where}: ${part.name} is no item`);
          assert.equal(present(parts.get(part.id), 'parts.get(part.id)').name, part.name, where);
          assert.equal(present(parts.get(part.id), 'parts.get(part.id)').kind, part.kind, where);
        }
        const expected = present(whole.get(root), 'whole .get(root)')
          .filter(one => one.entered && lost(one))
          .map(one => one.id);
        assert.deepEqual(
          read.errors.filter(error => error.code !== 'unknown-kind'),
          [],
          where,
        );
        assert.deepEqual(read.errors.map(error => error.itemId).sort(), expected.sort(), where);
        unknown += expected.length;
      }
    }
  } finally {
    provideTools(GIVEN);
  }
  assert.ok(unknown > 100);
});
