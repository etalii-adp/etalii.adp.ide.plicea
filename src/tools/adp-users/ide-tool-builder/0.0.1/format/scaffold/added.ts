/* The code a tool starts with that a person adds to items of other kinds, as a folder of the project (Add Tool): a way
   of showing such an item, and the call of its service that looks into it. */
import type { Texts } from '../work';

const WAY = `/* What the page of @NAME@ is of the item it was added to. */
import type { Tool } from @'../../../../../core/client/portal/tool/kit';
import { later } from @'../../../../../core/client/portal/tool/kit';

export const view: Tool = later(() => import(@'./opened.tsx'));
`;

const CLIENT = `/* What @NAME@ says of itself to the pages (src/core/client/contract/statement.ts, ToolClient): the way it adds to the items a
   person added it to, each kind by its name (tool.ts has them by their types, in addedTo). */
import type { AddedWay, ToolClient } from @'../../../../../core/client/contract/statement';
import { addedTo } from @'../tool';
import { view } from @'./view';

const KINDS: ReadonlyArray<AddedWay['kind']> = @KINDS@;

const adds: readonly AddedWay[] = KINDS.map(kind => ({
  kind,
  way: 'designer',
  view,
  added: addedTo.label,
  guests: true,
}));

export const tool = { adds } satisfies ToolClient;
`;

const OPENED = `/* What the page of @NAME@ asks its service and keeps while it shows. */
import { useEffect, useState } from @'preact/hooks';
import type { Item, ToolHost } from @'../../../../../core/client/portal/tool/kit';
import type { Looked } from @'../document';

/** What the service found where the tool was added to, once it answered, and what asks it again. */
export function useLooked(host: ToolHost, item: Item): { looked: Looked | undefined; again: () => void } {
  const [looked, setLooked] = useState<Looked>();
  const again = (): void => {
    host.service
      .call<Looked>(item, 'look', {}, 'adp/@TOOL@')
      .then(setLooked)
      /* what fails is said in the Problems */
      .catch((error: unknown) => {
        host.problems.failed(item, error instanceof Error ? error.message : String(error));
      });
  };
  useEffect(again, [item.id]);
  return { looked, again };
}
`;

const TEMPLATE = `/* What the page of @NAME@ looks like. What it works out is in opened.ts. */
import type { VNode } from @'preact';
import { InfinitySpark, draw, type Item, type Tool, type ToolHost } from @'../../../../../core/client/portal/tool/kit';
import { useLooked } from @'./opened';

const Page = ({ host, item }: { host: ToolHost; item: Item }): VNode => {
  const { looked, again } = useLooked(host, item);
  return (
    <div class="tool @TOOL@">
      <div class="@TOOL@-page">
        <h2>{item.name}</h2>
        {looked ? (
          <ul>
            {looked.names.map(name => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        ) : (
          <InfinitySpark size={24} />
        )}
        <button type="button" class="btn" onClick={again}>
          Look Again
        </button>
      </div>
    </div>
  );
};
export const view: Tool = (area, item, host) => {
  draw(area, <Page key={item.id} host={host} item={item} />);
};
`;

const STYLE = `/* How the page of @NAME@ looks, in Plicea's own colours (src/core/client/portal/css/tokens.css). */
.@TOOL@ {
  overflow: auto;
}
.@TOOL@-page {
  padding: 20px;
}
`;

const DOCUMENT = `/* What @NAME@ says of the item it was added to. */
export interface Looked {
  readonly names: readonly string[];
}
`;

const CALLS = `/* What the page of @NAME@ asks its service, and the agent too: each call says what it takes, and its agent part makes it a
   function of the agent as well. */
import type { ToolCall, ToolCalls } from @'../../../../../../core/platform/service/tool-call';
import type { Looked } from @'../../document';

const look: ToolCall<Record<string, never>, Looked> = {
  title: 'Look into the item',
  arguments: { type: 'object', properties: {} },
  /* it reads and changes nothing, so a guest of a collaboration may have it answered */
  looked: true,
  run: async (_args, host) => ({
    names: [...((await host.names?.(host.address ?? '')) ?? [])].filter(name => !name.startsWith('.')).sort(),
  }),
  agent: {
    family: '@SHORT@',
    description: 'Lists what is in the folder of the item @NAME@ was added to.',
    meta: { title: 'Look into the item', effect: { does: 'reads' } },
    said: ({ names }) => (names.length ? names.join('\\n') : 'There is nothing in it.'),
  },
};
export const calls: ToolCalls = { look };
`;

const SERVICE = `/* What @NAME@ says of itself to the service (src/core/platform/service/statement.ts, ToolService). */
import type { ToolService } from @'../../../../../core/platform/service/statement';
import { calls } from @'./calls/calls';

export const tool = { calls } satisfies ToolService;
`;

const TEST = `/* What the service of @NAME@ answers. */
import assert from @'node:assert/strict';
import { test } from @'node:test';
import type { ToolServiceHost } from @'../../../../../core/platform/service/tool-service';
import { calls } from @'../service/calls/calls';

test('it lists what is in the folder, without what is hidden', async () => {
  const host = {
    address: 'Folder',
    names: (folder: string) => Promise.resolve(folder === 'Folder' ? ['b.md', '.adp', 'a.md'] : []),
  } as unknown as ToolServiceHost;
  assert.deepEqual(await calls.look?.run({}, host), { names: ['a.md', 'b.md'] });
});
`;

export const ADDED: Texts = {
  'document.ts': DOCUMENT,
  'client/client.ts': CLIENT,
  'client/view.ts': WAY,
  'client/opened.ts': OPENED,
  'client/opened.tsx': TEMPLATE,
  'client/view.css': STYLE,
  'service/service.ts': SERVICE,
  'service/calls/calls.ts': CALLS,
  'tests/@TOOL@.test.ts': TEST,
};
