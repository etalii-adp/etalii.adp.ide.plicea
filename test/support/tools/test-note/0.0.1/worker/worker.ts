/* The work of the test note beside the service (src/core/platform/service/tool-work.ts): it counts what it was asked, so
   that a test sees whether a worker is the one it asked before, waits, fails or never ends, as it is told. */
import type { ToolWork } from '../../../../../../src/core/platform/service/tool-work';

let asked = 0;
export const work: ToolWork = {
  async run(request) {
    const { text, waitMs = 0, fails = false } = request as { text: string; waitMs?: number; fails?: boolean };
    asked++;
    await new Promise(done => setTimeout(done, waitMs));
    if (fails) {
      throw new Error(`${text} went wrong`);
    }
    return { text: text.toUpperCase(), asked };
  },
};
