/* What a report definition offers the agent a person set (src/core/platform/service/agent.ts): the functions every
   reporting tool has (library-report, service/agent.ts), on the format of this one. */
import { reportAgent } from '../../../../../libraries/library-report/0.0.1/public';
import { rdl } from '../../format/format';

export const agent = reportAgent(
  rdl,
  'rdl',
  'An RDL report is a report definition (.rdl) as SQL Server Reporting Services, Report Builder and Power BI read it: a page with a body, a header and a footer, on which texts, tables, charts, gauges, pictures and shapes show the rows of its data sets.',
);
