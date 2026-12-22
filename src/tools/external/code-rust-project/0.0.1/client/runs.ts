/* The run configurations a Rust project offers the run widget of the title bar, as RustRover makes one of each program
   of a crate: its src/main.rs, those of src/bin and those its Cargo.toml declares, stopped while one runs. Build and
   Check are the solution's, and tests are run by Rust Tests where a person added it. A crate whose file is not read yet
   offers none until it is read. */
import type { Item, RunConfiguration, ToolHost } from '../../../../../core/client/common/tool/kit';
import { profileOf, programRuns } from '../../../../libraries/library-rust/0.0.1/client/public';
import { kind } from '../tool';

const TYPE = `adp/${kind.called}`;

export const runs = (items: readonly Item[], host: ToolHost): RunConfiguration[] =>
  items.flatMap(item => programRuns(host, item, TYPE, 'Rust Projects', () => profileOf(host, item)));
