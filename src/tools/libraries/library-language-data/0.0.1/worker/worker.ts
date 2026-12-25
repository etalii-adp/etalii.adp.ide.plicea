/* The work of the data languages beside the service (src/core/platform/service/tool-work.ts): a JSON or a YAML text is
   checked against its schema, completed and described here, so that neither typing nor the storage waits for it. */
import type { ToolWork } from '../../../../../core/platform/service/tool-work';
import type { DataAsked } from '../asked';
import { answered } from '../data';

const FORMS = new Set(['json', 'yaml']);
const DOES = new Set(['check', 'complete', 'describe']);

export const work: ToolWork = {
  run: request => {
    const asked = request as Partial<DataAsked> | null;
    if (!asked || typeof asked.text !== 'string' || !FORMS.has(String(asked.as)) || !DOES.has(String(asked.do))) {
      throw new Error('The data languages were asked something they do not answer.');
    }
    return answered(asked as DataAsked);
  },
};
