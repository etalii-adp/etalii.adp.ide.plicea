/* The settings panel of the analysis (Settings > Tools, .NET Sonar analysis): the SonarQube server, its token, the
   scanner, and what an analysis takes in (../settings.ts). */
import type { ToolSetting } from '../../../../../core/client/common/tool/kit';
import { DEFAULT_SERVER, SETTING } from '../settings';

export const settings: readonly ToolSetting[] = [
  {
    key: SETTING.server,
    label: 'SonarQube server',
    about:
      'The address of the SonarQube the code is analysed with, as http://localhost:9000 for one on this computer. One on another computer is named by its https address. Only you or the host instance set it, never a project or a workspace.',
    kind: 'text',
    own: true,
    found: true,
    placeholder: DEFAULT_SERVER,
    fallback: '',
  },
  {
    key: SETTING.token,
    label: 'Token',
    about:
      'A user token of SonarQube, made under My Account > Security. Plicea keeps it for you, never shows it again, and gives it to the scanner and the server alone.',
    kind: 'secret',
    fallback: '',
  },
  {
    key: SETTING.scanner,
    label: 'SonarScanner for .NET',
    about:
      'The dotnet-sonarscanner program, by its whole path or that of the folder it is in. Left empty, it is looked for on the PATH and among the .NET tools of your home folder (~/.dotnet/tools). Only you or the host instance set it, never a project or a workspace.',
    kind: 'text',
    own: true,
    found: true,
    placeholder: 'dotnet-sonarscanner on the PATH',
    fallback: '',
  },
  {
    key: SETTING.tests,
    label: 'Run the tests',
    about:
      'Whether an analysis runs the tests too and shows what they came to, until you choose otherwise in the Analysis view.',
    kind: 'toggle',
    fallback: true,
  },
  {
    key: SETTING.coverage,
    label: 'Measure the code coverage',
    about:
      'Whether an analysis that runs the tests also measures which lines they run, until you choose otherwise in the Analysis view. The projects of tests need the coverlet.collector package, which the xUnit template has.',
    kind: 'toggle',
    fallback: true,
  },
  {
    key: SETTING.exclusions,
    label: 'Files to leave out',
    about:
      'Patterns of files that are not analysed, with a comma between them, as **/Migrations/**, **/*.g.cs. What a build writes (bin, obj and TestResults) is always left out.',
    kind: 'text',
    placeholder: '**/Migrations/**, **/*.g.cs',
    fallback: '',
  },
  {
    key: SETTING.problems,
    label: 'Findings in the Problems',
    about: 'Which findings of the last analysis the Problems list beside the tests that fail.',
    kind: 'choice',
    options: [
      ['high', 'Blocker and high'],
      ['all', 'All of them'],
      ['none', 'None'],
    ],
    fallback: 'high',
  },
];
