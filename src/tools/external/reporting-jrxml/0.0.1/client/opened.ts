/* Designer: a JasperReports report, on the designer every reporting tool has (library-report), which is given the format. */
import { reportDesigner } from '../../../../libraries/library-report/0.0.1/client/public';
import { emptyReport } from '../disk/report';
import { jrxml } from '../format/format';

export const view = reportDesigner(jrxml, emptyReport);
