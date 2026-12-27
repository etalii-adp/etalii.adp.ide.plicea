/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by
   tools.mjs. The language of Rust files, served by rust-analyzer: the calls are those ide-language makes for every
   language, and what the setting of the program comes to is found, or offered to be installed, as ide-language does
   it for any program. rust-analyzer reads a project with Rust's own tools, so both say in one line where those are
   not on the computer and where they are found (FR-028). */
import type { ToolFound } from '../../../../../core/platform/service/tool-call';
import type { ToolService } from '../../../../../core/platform/service/statement';
import {
  languageCalls,
  languageDisposed,
  languageFound,
  programFound,
  type LanguageSaid,
  type ProgramSaid,
} from '../../../../ide/ide-language/0.0.1/public';
import { RUST_ANALYZER, RUST_FROM, SETTING } from '../installable';
import { io, named } from '../tool';

/** the version in what `rust-analyzer --version` writes, as `rust-analyzer 0.3.3162-standalone` */
export const versionOf = (written: string): string => /^rust-analyzer\s+(\d\S*)/m.exec(written)?.[1] ?? '';

const program: ProgramSaid = {
  tool: { named, io },
  command: 'rust-analyzer',
  setting: SETTING.program,
  version: { arguments: ['--version'], read: versionOf },
  installable: RUST_ANALYZER,
};

/** What is said where Rust's own tools are not on the computer. */
export const NO_RUST = `rust-analyzer reads a project with Rust's own tools, and cargo is not on the PATH: install Rust from ${RUST_FROM}, which Plicea does not do for you, since that changes your computer.`;

const found = programFound(program);
const programSetting = languageFound(program);
const settingFound: ToolFound = async host => {
  const said = await programSetting(host);
  if (said && !(await host.io(program.tool).locate('cargo'))) {
    throw new Error(`${said}. ${NO_RUST}`);
  }
  return said;
};

export const said: LanguageSaid = {
  name: 'Rust',
  endings: named.serves,
  id: () => 'rust',
  program: {
    tool: program.tool,
    find: async host => {
      const one = await found(host);
      if (!(await host.io(program.tool).locate('cargo'))) {
        throw new Error(NO_RUST);
      }
      return one;
    },
    arguments: [],
    /* it runs the build scripts and the procedural macros of the project it opens */
    runsCode: true,
  },
};

export const tool = {
  calls: languageCalls(said),
  found: { [SETTING.program]: settingFound },
  dispose: () => {
    languageDisposed(said);
  },
} satisfies ToolService;
