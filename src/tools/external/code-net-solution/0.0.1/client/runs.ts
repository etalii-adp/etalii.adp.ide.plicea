/* The run configurations a .NET solution offers the run widget of the title bar, as Rider offers a solution's: Build,
   which builds every project of it in the build type its designer chose. Its projects offer their own (the .NET
   Project's runs), so its startup project is run there, and its tests are run by .NET XUnit Tests where a person added
   it. */
import type { Item, RunConfiguration, ToolHost } from '../../../../../core/client/common/tool/kit';
import { defaultBuildType, dotnetOf } from '../../../../libraries/library-dotnet/0.0.1/client/public';
import { kind } from '../tool';

const TYPE = `adp/${kind.called}`;

/* the build type the designer of a solution chose, in this browser */
const configurationOf = (host: ToolHost, item: Item): string =>
  (host.shell.looked(`netsln:${item.id}`) as { configuration?: string } | null)?.configuration ??
  defaultBuildType(host);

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
    ];
  });
