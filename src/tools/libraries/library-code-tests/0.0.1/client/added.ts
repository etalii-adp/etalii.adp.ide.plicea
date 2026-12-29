/* The tool that a person adds to see and run the tests of a language: it adds Tests to the ways an item shows in, right of
   its own, Run Tests to its context menu and Tests in it to the run widget of the title bar. The view and the tests are
   loaded the first time either is used. */
import type { KindName } from '../../../../../core/platform/shapes';
import { later } from '../../../../../core/client/portal/tool/kit';
import type { AddedWay } from '../../../../../core/client/contract/statement';
import type { Case, Test, TestLanguage } from './language';
import type { TestLevels } from './levels';

/** The ways a tool of tests adds, to each of the kinds a person can add it to. */
export function addedTests<One extends Test, Result extends Case>(given: {
  readonly kinds: readonly KindName[];
  /* its name as a person adds it, which is the group of its runs in the run widget too, and what tells those runs from
     another language's */
  readonly name: string;
  readonly id: string;
  readonly load: () => Promise<{
    readonly language: TestLanguage<One, Result>;
    readonly tests: TestLevels<One, Result>;
  }>;
}): AddedWay[] {
  const view = later(() =>
    Promise.all([import('./opened.tsx'), given.load()]).then(([opened, { language, tests }]) => ({
      view: opened.testsTool(language, tests),
    })),
  );
  return given.kinds.map(kind => ({
    kind,
    way: 'tests',
    view,
    added: given.name,
    menu: (item, host) => [
      {
        label: 'Run Tests',
        icon: 'beaker',
        action: () => void given.load().then(({ tests }) => tests.runAll(host, item)),
      },
    ],
    /* each item it was added to runs its tests from the run widget */
    runs: (items, host) =>
      items.map(item => ({
        id: `${item.id}:${given.id}`,
        label: `Tests in ${item.name}`,
        icon: 'beaker',
        group: given.name,
        run: () => void given.load().then(({ tests }) => tests.runAll(host, item)),
      })),
  }));
}
