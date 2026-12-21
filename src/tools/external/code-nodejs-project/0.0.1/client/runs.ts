/* The run configurations a Node.js project offers the run widget of the title bar, as WebStorm makes one of each npm
   script it can start: every script of its package.json but build and test (start, dev, serve), stopped while it runs.
   Build is the solution's, and tests are run by Node.JS Tests where a person added it. A package whose file is not read
   yet offers none until it is read. */
import type { Item, RunConfiguration, ToolHost } from '../../../../../core/client/common/tool/kit';
import { scriptRuns } from '../../../../libraries/library-nodejs/0.0.1/client/public';
import { kind } from '../tool';

const TYPE = `adp/${kind.called}`;

export const runs = (items: readonly Item[], host: ToolHost): RunConfiguration[] =>
  items.flatMap(item => scriptRuns(host, item, TYPE, 'Node.js Projects', 'play'));
