/* What a report offers the agent a person set (src/core/platform/service/agent.ts), the same for every format: its page,
   its items and its data in words, each item with its key, and the functions that change it as the Toolbox, the
   Properties, the data grid and the context menu of the designer do, through the same operations of the format
   (model/format.ts). Every parameter is of its own type. Each change answers what it made and what is wrong afterwards,
   and a chart answers what it shows, worked out from the data, so that a mistake in it is seen without a picture. The
   only files read are those beside the report that it reads its own data from. */
import type { ReportFormat } from '../../format/format';
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import type { Doc } from '../agent-args';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { meta } from './meta';
import { ReportRows } from './rows';
import { chartFunctions } from './chart-functions';
import { itemFunctions } from './item-functions';
import { dataFunctions } from './data-functions';

/** The agent's form of a report of a format, whose functions are called name_…; about says what is its own. */
export function reportAgent(format: ReportFormat, name: string, about: string): AgentForm<Doc> {
  const agent = new ReportRows(format);
  return {
    name,
    about: `${about} Read it with read_report first; it lists each item by its key, its data and its sections. Everything is measured in points, 72 to an inch. A report shows data: put the rows in it with add_data, then show them with add_chart and add_table, and say what they mean with add_text. The answer of add_chart and set_chart says what the chart shows, so look whether that is what was asked. ${agent.expressions.about}`,
    read: source => source,
    write: doc => doc,
    unread: doc => format.read(doc).fault?.message,
    describe: doc => agent.describe(doc),
    functions: withMeta([...chartFunctions(agent), ...itemFunctions(agent), ...dataFunctions(agent)], meta),
  };
}
