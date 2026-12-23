/* The run configurations a Python solution offers the run widget of the title bar: Compile, which compiles every project
   of it, and the programs of its own project where it has one, run and debugged. Its projects offer their own programs
   (the Python Project's runs), and its tests are run by Python Tests where a person added it. */
import type { Item, RunConfiguration, ToolHost } from '../../../../../core/client/common/tool/kit';
import { programRuns, pythonOf } from '../../../../libraries/library-python/0.0.1/client/public';
import { kind } from '../tool';

const TYPE = `adp/${kind.called}`;
const GROUP = 'Python Solutions';

export const runs = (items: readonly Item[], host: ToolHost): RunConfiguration[] =>
  items.flatMap((item): RunConfiguration[] => [
    {
      id: `${item.id}:compile`,
      label: `Compile ${item.name}`,
      icon: 'hammer',
      group: GROUP,
      run: () => void pythonOf(host, item, TYPE).compile(),
    },
    ...programRuns(host, item, TYPE, GROUP),
  ]);
