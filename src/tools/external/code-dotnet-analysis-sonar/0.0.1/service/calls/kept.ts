/* The last analysis of an item, kept for the person who ran it in the program's data folder, so that it is there when
   the page is opened again and for the agent. */
import type { ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import type { AnalysisReport } from '../../format/report';

type Keeps = Pick<ToolServiceHost, 'item' | 'project' | 'kept' | 'keep'>;
/* the shape of a report changes with the tool: one kept in another shape is read as none */
const SHAPE = 1;
const nameOf = (host: Keeps): string => `${host.project.replace(/[^\w-]/g, '-')}/${host.item}.json`;

/** The last report kept of an item for the person who asks; none where there is none or it has another shape. */
export async function keptReport(host: Keeps): Promise<AnalysisReport | null> {
  const text = await host.kept(nameOf(host));
  if (!text) {
    return null;
  }
  try {
    const read = JSON.parse(text) as { shape?: number; report?: AnalysisReport };
    return read.shape === SHAPE && read.report ? read.report : null;
  } catch {
    return null;
  }
}
export const keepReport = (host: Keeps, report: AnalysisReport): Promise<void> =>
  host.keep(nameOf(host), JSON.stringify({ shape: SHAPE, report }));
