/* What is wrong in the file of a report, checked on the service whenever the file changes: where it is not well-formed,
   an expression cannot be read, or a data set or a field that is asked for is not there, as errors; and what of the
   report is not shown here, as warnings. Each is said on the line it is written in. A report that asks for rows beside
   it is told where that file is not there. */
import type { FindingChecks } from '../../../../../core/platform/service/statement';
import type { ReportFormat } from '../format/format';

export const reportChecks =
  (format: ReportFormat): FindingChecks =>
  file => {
    const { findings, fault } = format.read(file.text);
    return [...(fault ? [fault] : []), ...findings].map(({ severity, message, line, column }) => ({
      severity,
      message,
      line,
      column,
    }));
  };
