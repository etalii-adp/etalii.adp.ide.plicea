/* What is wrong in an SVG file, checked on the service whenever the file changes (format/findings.ts): where it is no
   well-formed XML, its root is no svg, or a size, a path, a transform or a viewBox cannot be read, as errors; an id used
   twice, a reference to nothing, and what of the file is not run or not shown here (scripts, foreign content, pictures
   from elsewhere), as warnings. Each is said on the line it is written in. */
import type { FindingChecks } from '../../../../../../core/platform/service/statement';
import { findingsOf } from '../../format/findings';
import { readSvg } from '../../format/read';

export const checks: FindingChecks = file =>
  findingsOf(readSvg(file.text)).map(({ severity, message, line, column }) => ({ severity, message, line, column }));
