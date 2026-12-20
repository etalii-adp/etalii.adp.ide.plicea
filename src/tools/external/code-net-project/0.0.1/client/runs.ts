/* The run configurations a .NET project offers the run widget of the title bar, as Rider makes one of each project it
   can start and of each project of tests: a console or a Windows application is run in the build type its designer
   chose (Debug where none was), started to be debugged in Debug, and stopped while it runs; a project of tests runs its
   tests. A class library offers none: it is built with what uses it. A project whose file is not read yet is offered as
   an application until it is read. */
import type { Item, RunConfiguration, ToolHost } from '../../../../../core/client/common/tool/kit';
import { isRunnable, isTestProject, readCsproj } from '../../../../libraries/library-dotnet/0.0.1/public';
import { dotnetOf, stateOf } from '../../../../libraries/library-dotnet/0.0.1/client/public';
import { kind } from '../tool';

const TYPE = `adp/${kind.called}`;

/* the build type the designer of a project chose, in this browser */
const configurationOf = (host: ToolHost, item: Item): string =>
  (host.shell.looked(`netproj:${item.id}`) as { configuration?: string } | null)?.configuration ?? 'Debug';

export const runs = (items: readonly Item[], host: ToolHost): RunConfiguration[] =>
  items.flatMap((item): RunConfiguration[] => {
    /* the document of a project file is its text, as the hierarchy reads it */
    const doc = host.hierarchy.doc<unknown>(item);
    const project = typeof doc === 'string' ? readCsproj(doc) : null;
    const runner = () => dotnetOf(host, item, TYPE);
    if (project && isTestProject(project))
      return [
        {
          id: `${item.id}:tests`,
          label: `Tests in ${item.name}`,
          icon: 'beaker',
          group: '.NET Tests',
          run: () => void runner().test(configurationOf(host, item)),
          debug: () => void runner().test('Debug'),
        },
      ];
    if (project && !isRunnable(project)) return [];
    return [
      {
        id: `${item.id}:run`,
        label: item.name,
        icon: kind.icon,
        group: '.NET Projects',
        run: () => void runner().run(configurationOf(host, item)),
        debug: () => void runner().run('Debug', { debug: true }),
        stop: stateOf(item).running ? () => runner().stop() : undefined,
      },
    ];
  });
