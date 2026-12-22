/* The run configurations a .NET project offers the run widget of the title bar, as Rider makes one of each project it
   can start: a console or a Windows application is run in the build type its designer chose (the default of the .NET settings where none was),
   built in Debug and debugged in the IDE (its breakpoints, the Debug tool window), and stopped while it runs. A class library and a project of tests offer none: a
   library is built with what uses it, and tests are run by .NET XUnit Tests where a person added it. A project whose
   file is not read yet is offered as an application until it is read. */
import type { Item, RunConfiguration, ToolHost } from '../../../../../core/client/common/tool/kit';
import { isRunnable, isTestProject, readCsproj } from '../../../../libraries/library-dotnet/0.0.1/public';
import {
  debugProject,
  defaultBuildType,
  dotnetOf,
  stateOf,
} from '../../../../libraries/library-dotnet/0.0.1/client/public';
import { kind } from '../tool';

const TYPE = `adp/${kind.called}`;

/* the build type the designer of a project chose, in this browser */
const configurationOf = (host: ToolHost, item: Item): string =>
  (host.shell.looked(`netproj:${item.id}`) as { configuration?: string } | null)?.configuration ??
  defaultBuildType(host);

export const runs = (items: readonly Item[], host: ToolHost): RunConfiguration[] =>
  items.flatMap((item): RunConfiguration[] => {
    /* the document of a project file is its text, as the hierarchy reads it */
    const doc = host.hierarchy.doc<unknown>(item);
    const project = typeof doc === 'string' ? readCsproj(doc) : null;
    const runner = () => dotnetOf(host, item, TYPE);
    if (project && (isTestProject(project) || !isRunnable(project))) {
      return [];
    }
    return [
      {
        id: `${item.id}:run`,
        label: item.name,
        icon: kind.icon,
        group: '.NET Projects',
        run: () => void runner().run(configurationOf(host, item)),
        debug: () => void debugProject(host, item, TYPE),
        stop: stateOf(item).running
          ? () => {
              runner().stop();
            }
          : undefined,
      },
    ];
  });
