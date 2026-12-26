/* What a new report starts with: where a person adds one, a page with a title, a chart and a table of a few example
   rows, to show how the parts belong together; where the agent adds one, an empty page, which it fills itself. */
import { emptyReport, exampleReport } from './report';

export const newExampleFile = (name: string): string => exampleReport(name);

export const newEmptyFile = (): string => emptyReport();
