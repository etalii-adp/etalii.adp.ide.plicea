/* The run configurations a .NET solution offers the run widget of the title bar, as Rider offers a solution's: Build,
   which builds every project of it in the build type its designer chose, and All Tests, which runs the tests of every
   project of tests in it. Its projects offer their own (the .NET Project's runs), so its startup project is run there. */
import type { Item, RunConfiguration, ToolHost } from '../../../../../core/client/common/tool/kit';
import { dotnetOf } from '../../../../libraries/library-dotnet/0.0.1/client/public';
import { kind } from '../tool';

const TYPE = `adp/${kind.called}`;

/* the build type the designer of a solution chose, in this browser */
const configurationOf = (host: ToolHost, item: Item): string =>
  (host.shell.looked(`netsln:${item.id}`) as { configuration?: string } | null)?.configuration ?? 'Debug';

export const runs = (items: readonly Item[], host: ToolHost): RunConfiguration[] =>
  items.flatMap((item): RunConfiguration[] => {
    const runner = () => dotnetOf(host, item, TYPE);
    return [
      {
        id: `${item.id}:build`,
        label: `Build ${item.name}`,
        icon: 'hammer',
        group: '.NET Solutions',
        run: () => void runner().build(configurationOf(host, item)),
      },
      {
        id: `${item.id}:tests`,
        label: `All Tests in ${item.name}`,
        icon: 'beaker',
        group: '.NET Tests',
        run: () => void runner().test(configurationOf(host, item)),
        debug: () => void runner().test('Debug'),
      },
    ];
  });
