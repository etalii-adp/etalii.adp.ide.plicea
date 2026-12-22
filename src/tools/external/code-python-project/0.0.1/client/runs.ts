/* The run configurations a Python project offers the run widget of the title bar, as PyCharm makes one of each program:
   those its pyproject.toml installs, its packages with a __main__.py and its main.py, each run or debugged, and stopped
   while it runs. Compile is the solution's and the designer's, and tests are run by Python Tests where a person added it.
   A project whose file is not read yet offers none until it is read. */
import type { Item, RunConfiguration, ToolHost } from '../../../../../core/client/common/tool/kit';
import { programRuns } from '../../../../libraries/library-python/0.0.1/client/public';
import { kind } from '../tool';

const TYPE = `adp/${kind.called}`;

export const runs = (items: readonly Item[], host: ToolHost): RunConfiguration[] =>
  items.flatMap(item => programRuns(host, item, TYPE, 'Python Projects'));
