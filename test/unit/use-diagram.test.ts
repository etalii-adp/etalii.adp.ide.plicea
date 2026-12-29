/* What every diagram keeps while it is open (src/core/client/portal/tool/kit/diagram.ts): what is wrong with the
   document is listed in the Problems, marked by the element it is about, and gone from the list once the diagram
   closes. The hook runs in a component that draws nothing, in an element that is none of a browser. */
import { type ComponentType, h, render } from 'preact';
import type { DiagramOf, DiagramShown } from '../../src/core/client/portal/tool/kit/diagram';
import assert from 'node:assert/strict';
import { setTimeout as later } from 'node:timers/promises';
import { afterEach, beforeEach, test } from 'node:test';
import { standIn } from '../support/stand-in';
import { useDiagram } from '../../src/core/client/portal/tool/kit/diagram';

interface Doc {
  readonly parts: readonly string[];
}
interface Listed {
  readonly severity: string;
  readonly message: string;
  readonly select?: (() => void) | undefined;
}

/* the keys that are held are heard at the window */
const page = globalThis as { window?: unknown };
beforeEach(() => {
  page.window = new EventTarget();
});
afterEach(() => {
  delete page.window;
});

/* a room preact draws nothing in */
const room = (): Element => standIn({ nodeType: 1, childNodes: [], firstChild: null, insertBefore: () => undefined });

const open = async (own: Partial<DiagramOf<Doc, { message: string; element?: string }>>) => {
  const told: Listed[][] = [];
  const picked: string[] = [];
  const shown = standIn<DiagramShown<Doc>>({
    host: { problems: { report: (_: unknown, found: Listed[]) => void told.push(found) } },
    item: { id: 'one' },
    doc: { parts: ['a'] },
    picked: '',
    pick: (element: string) => void picked.push(element),
    locked: false,
    change: () => Promise.resolve(),
    renaming: () => null,
    rename: () => undefined,
  });
  const seen: { findingOf?: ReadonlyMap<string, { message: string }> } = {};
  const Diagram: ComponentType = () => {
    seen.findingOf = useDiagram<Doc, { message: string; element?: string }>(shown, {
      name: 'The diagram',
      field: '.edit',
      idOf: (_, element) => element,
      ...own,
    }).findingOf;
    return null;
  };
  const at = room();
  render(h(Diagram, {}), at);
  await later(150);
  return {
    told,
    picked,
    seen,
    close: async () => {
      render(null, at);
      await later(150);
    },
  };
};

test('what is wrong with a diagram is listed in the Problems, and gone once it closes', async () => {
  const { told, picked, seen, close } = await open({
    findings: () => [{ message: 'It has no name.', element: 'p.0' }],
  });
  const found = told.at(-1)?.[0];
  assert.ok(found);
  assert.equal(found.message, 'It has no name.');
  assert.equal(found.severity, 'warning');
  found.select?.();
  assert.deepEqual(picked, ['p.0']);
  assert.equal(seen.findingOf?.get('p.0')?.message, 'It has no name.');
  await close();
  assert.deepEqual(told.at(-1), []);
});

test('a diagram that lists nothing itself leaves the list of its document alone', async () => {
  const { told, close } = await open({});
  await close();
  assert.deepEqual(told, []);
});
