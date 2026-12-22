/* What a browser keeps of the designer of a Rust item beside the file, as RustRover keeps a run configuration beside
   the project rather than in it: the page that shows, the profile it is built in and the program it runs. */
import type { Item, ToolHost } from '../../../../../core/client/common/tool/kit';
import { PROFILES, type Profile } from '../calls';
import { rustOf, useRust, type RustRuns } from './runner';
import { programOf, type ProgramChoice } from './programs';

interface Look {
  readonly page?: string;
  readonly profile?: Profile;
  readonly program?: string;
}
const nameOf = (item: Item): string => `rust:${item.id}`;
const lookedAt = (host: ToolHost, item: Item): Look => (host.shell.looked(nameOf(item)) as Look | undefined) ?? {};

/** The profile a person chose for an item, for its run configurations. */
export const profileOf = (host: ToolHost, item: Item): Profile => lookedAt(host, item).profile ?? 'debug';

/** What the bar of actions of a workspace or a crate shows and does. */
export interface RustActions {
  readonly runs: RustRuns;
  readonly profile: Profile;
  chooseProfile: (profile: string) => void;
  readonly programs: readonly ProgramChoice[];
  readonly program: string;
  chooseProgram: (value: string) => void;
  run: () => void;
}
/** What the designer of a workspace and that of a crate share of what is chosen and run: the bar, and the page that
    shows. */
export interface RustDesigner<P extends string> extends RustActions {
  readonly page: P;
  choosePage: (page: P) => void;
}

/** Works that out, of the pages the designer has and the programs it offers. */
export function useDesigner<P extends string>(
  host: ToolHost,
  item: Item,
  type: string,
  pages: readonly [P, ...P[]],
  programs: readonly ProgramChoice[],
): RustDesigner<P> {
  const runs = useRust(host, item, type);
  const look = lookedAt(host, item);
  const kept = (more: Look): void => {
    host.shell.look(nameOf(item), { ...look, ...more });
    host.shell.redraw();
  };
  const profile = look.profile ?? 'debug';
  const program = (programs.find(one => one.value === look.program) ?? programs[0])?.value ?? '';
  return {
    page: pages.find(one => one === look.page) ?? pages[0],
    choosePage: page => {
      kept({ page });
    },
    runs,
    profile,
    chooseProfile: value => {
      kept({ profile: PROFILES.find(one => one === value) ?? 'debug' });
    },
    programs,
    program,
    chooseProgram: value => {
      kept({ program: value });
    },
    run: () => {
      if (program) {
        const chosen = programOf(program);
        void rustOf(host, item, type).run(chosen.program, { profile, ...(chosen.path ? { crate: chosen.path } : {}) });
      }
    },
  };
}
