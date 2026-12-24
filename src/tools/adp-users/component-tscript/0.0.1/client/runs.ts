/* The run configurations a component offers the run widget of the title bar: its build, stopped while it runs, as the
   button over its canvas does (parts.ts). A component without a build script offers none. */
import type { Item, RunConfiguration, ToolHost } from '../../../../../core/client/common/tool/kit';
import { nodeOf, stateOf } from '../../../../libraries/library-nodejs/0.0.1/client/public';
import { readPackageJson } from '../../../../libraries/library-nodejs/0.0.1/public';
import { kind } from '../tool';
import { TYPE } from './parts';

/* whether it has a build script, as far as its package.json is read */
const builds = (host: ToolHost, item: Item): boolean => {
  const text = host.hierarchy.file(item, 'package.json')?.text;
  return text === undefined || readPackageJson(text).scripts.some(one => one.name === 'build');
};

export const runs = (items: readonly Item[], host: ToolHost): RunConfiguration[] =>
  items
    .filter(item => builds(host, item))
    .map(item => ({
      id: `${item.id}:build`,
      label: `Build (${item.name})`,
      icon: 'hammer',
      group: `${kind.label}s`,
      run: () => void nodeOf(host, item, TYPE).build(),
      stop: stateOf(item).working
        ? () => {
            nodeOf(host, item, TYPE).stop();
          }
        : undefined,
    }));
