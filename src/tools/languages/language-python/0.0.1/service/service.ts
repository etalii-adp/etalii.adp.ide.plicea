/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by
   tools.mjs. The language of Python files, served by ty: the calls are those ide-language makes for every language,
   and what the setting of the program comes to is found, or offered to be installed, as ide-language does it for any
   program. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import {
  languageCalls,
  languageDisposed,
  languageFound,
  programFound,
  type LanguageSaid,
  type ProgramSaid,
} from '../../../../ide/ide-language/0.0.1/public';
import { SETTING, TY } from '../installable';
import { io, named } from '../tool';

/** the version in what `ty --version` writes, as `ty 1.5.0` */
export const versionOf = (written: string): string => /^ty\s+(\d+\.\d+\.\d+\S*)/m.exec(written)?.[1] ?? '';

const program: ProgramSaid = {
  tool: { named, io },
  command: 'ty',
  setting: SETTING.program,
  version: { arguments: ['--version'], read: versionOf },
  installable: TY,
};

export const said: LanguageSaid = {
  name: 'Python',
  endings: named.serves,
  id: () => 'python',
  program: { tool: program.tool, find: programFound(program), arguments: ['server'] },
};

export const tool = {
  calls: languageCalls(said),
  found: { [SETTING.program]: languageFound(program) },
  dispose: () => {
    languageDisposed(said);
  },
} satisfies ToolService;
