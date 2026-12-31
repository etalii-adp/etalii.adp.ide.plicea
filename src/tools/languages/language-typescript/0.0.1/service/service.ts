/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by
   tools.mjs. The language of TypeScript and JavaScript files, served by TypeScript's own program: the calls are those
   ide-language makes for every language, and what the setting of the program comes to is found, or offered to be
   installed, as ide-language does it for any program. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import {
  languageCalls,
  languageDisposed,
  languageFound,
  programFound,
  type LanguageSaid,
  type ProgramSaid,
} from '../../../../ide/ide-language/0.0.1/public';
import { SETTING, TYPESCRIPT } from '../installable';
import { io, named } from '../tool';

/** The version in what `tsc --version` writes, as `Version 7.1.2`: none of a version before 7, whose program is no
    language service. */
export const versionOf = (written: string): string => {
  const version = /^Version\s+(\d+)(\.\d+\.\d+\S*)/m.exec(written);
  return version && Number(version[1]) >= 7 ? `${version[1]}${version[2]}` : '';
};

const program: ProgramSaid = {
  tool: { named, io },
  command: 'tsc',
  setting: SETTING.program,
  version: { arguments: ['--version'], read: versionOf },
  installable: TYPESCRIPT,
};

const IDS: Readonly<Record<string, string>> = {
  ts: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  tsx: 'typescriptreact',
  js: 'javascript',
  jsx: 'javascriptreact',
};

export const said: LanguageSaid = {
  name: 'TypeScript',
  endings: named.serves,
  id: file => IDS[file.slice(file.lastIndexOf('.') + 1).toLowerCase()] ?? 'typescript',
  program: { tool: program.tool, find: programFound(program), arguments: ['--lsp', '--stdio'] },
};

export const tool = {
  calls: languageCalls(said),
  found: { [SETTING.program]: languageFound(program) },
  dispose: () => {
    languageDisposed(said);
  },
} satisfies ToolService;
