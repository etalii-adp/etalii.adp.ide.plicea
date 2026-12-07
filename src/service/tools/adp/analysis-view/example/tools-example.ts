/* An analysis view in the showcase's example data: the figures one that nobody wrote yet shows, from
   tools-example.yaml beside this. */
import type { DashboardDocument } from '../../../../../client/tools/adp/analysis-view/tools-document';
import type { ToolExample } from '../../../example';

interface DashboardsData {
  note: string;
  otherwise: Omit<DashboardDocument, 'note'>;
}

export const example: ToolExample<DashboardsData> = {
  unwritten: ({ data }) => JSON.stringify({ note: data.note, ...data.otherwise } satisfies DashboardDocument),
};
