/* What a JasperReports report offers the agent a person set (src/core/platform/service/agent.ts): the functions every
   reporting tool has (library-report, service/agent.ts), on the format of this one. */
import { reportAgent } from '../../../../../libraries/library-report/0.0.1/public';
import { jrxml } from '../../format/format';

export const agent = reportAgent(
  jrxml,
  'jrxml',
  'A JRXML report is a report of JasperReports (.jrxml) as Jaspersoft Studio and JasperReports Server read it: a page with sections from the title to the summary, of which one is there for each row, on which texts, tables, charts, gauges, pictures and shapes show the rows of its data sets.',
);
