/* What is wrong in a report definition, checked on the service whenever the file changes (format/read.ts): where it is no
   well-formed XML or no report, and what an item, an expression or a chart asks for that is not there. */
import { reportChecks } from '../../../../../libraries/library-report/0.0.1/public';
import { rdl } from '../../format/format';

export const checks = reportChecks(rdl);
