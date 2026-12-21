/* The run configurations a Rust solution offers the run widget of the title bar, as RustRover offers a workspace's:
   Build and Check, which build and check every crate of it, and the programs of its own package where it has one. Its
   crates offer their own programs (the Rust Project's runs), and its tests are run by Rust Tests where a person added
   it. */
import type { Item, RunConfiguration, ToolHost } from '../../../../../core/client/common/tool/kit';
import { profileOf, programRuns, rustOf } from '../../../../libraries/library-rust/0.0.1/client/public';
import { kind } from '../tool';

const TYPE = `adp/${kind.called}`;
const GROUP = 'Rust Solutions';

export const runs = (items: readonly Item[], host: ToolHost): RunConfiguration[] =>
  items.flatMap((item): RunConfiguration[] => [
    {
      id: `${item.id}:build`,
      label: `Build ${item.name}`,
      icon: 'hammer',
      group: GROUP,
      run: () => void rustOf(host, item, TYPE).build(profileOf(host, item)),
    },
    {
      id: `${item.id}:check`,
      label: `Check ${item.name}`,
      icon: 'check',
      group: GROUP,
      run: () => void rustOf(host, item, TYPE).check(),
    },
    ...programRuns(host, item, TYPE, GROUP, () => profileOf(host, item)),
  ]);
