/* The run configurations a Node.js solution offers the run widget of the title bar, as WebStorm offers a package.json's:
   Install, which installs the dependencies of every package of it with npm, Build, which runs its build script, and each
   other script of its own package.json (start, dev). Its packages offer their own scripts (the Node.js Project's runs),
   and its tests are run by Node.JS Tests where a person added it. */
import type { Item, RunConfiguration, ToolHost } from '../../../../../core/client/common/tool/kit';
import { nodeOf, scriptRuns } from '../../../../libraries/library-nodejs/0.0.1/client/public';
import { kind } from '../tool';

const TYPE = `adp/${kind.called}`;
const GROUP = 'Node.js Solutions';

export const runs = (items: readonly Item[], host: ToolHost): RunConfiguration[] =>
  items.flatMap((item): RunConfiguration[] => {
    const runner = () => nodeOf(host, item, TYPE);
    return [
      {
        id: `${item.id}:install`,
        label: `Install ${item.name}`,
        icon: 'download',
        group: GROUP,
        run: () => void runner().install(),
      },
      {
        id: `${item.id}:build`,
        label: `Build ${item.name}`,
        icon: 'hammer',
        group: GROUP,
        run: () => void runner().build(),
      },
      ...scriptRuns(host, item, TYPE, GROUP, 'play'),
    ];
  });
